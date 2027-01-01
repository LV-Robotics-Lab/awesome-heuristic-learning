"""Run both unmodified simulation releases and two crossed combinations.

A build produces a single losslessly packed robot, static scene deltas, and
one RGB pair per setup. Actions and dynamic states remain outside the site.
"""
import argparse
import gzip
from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import platform
import struct
import sys
from xml.etree import ElementTree as ET

import cv2
import mujoco as mj
import numpy as np
import PIL


HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[1] / 'docs' / 'lab' / 'novak101'
VERSIONS = ('v2', 'v1')
LAYOUTS = [*(str(i) for i in range(300, 320)), *(str(i) for i in range(200, 220)),
           *(str(i)+'r' for i in range(300, 305))]


def digest(value):
    return sha256(value).hexdigest()


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False)+'\n')


def check(root, links):
    for name, sig in links.items():
        if digest((root / name).read_bytes()) != sig:
            raise ValueError(f'Unexpected file at {root / name}')


def module(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    item = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(item)
    return item


def install(base, old):
    pins = json.loads((DOCS / 'pins.json').read_text())
    assets = json.loads((HERE / 'assets.json').read_text())
    check(base, {**pins['v2']['files'], **assets})
    check(old, {**pins['v1']['files'], **{k: v for k, v in assets.items() if k.startswith('model/')}})
    for name in ('control.py', 'calib_sim.json'):
        assert pins['v1']['files'][name] == pins['v2']['files'][name]
    # Only the five pinned simulation sources and assets are used. The two
    # versions share the same calibration, robot assets and IK helper.
    sys.modules['control'] = module(base / 'control.py', 'control')
    simulations = {}
    policies = {}
    for key, path in [('v2', base), ('v1', old)]:
        sys.modules['desk_sim'] = desk = module(path / 'desk_sim.py', 'desk_sim')
        sys.modules['policy'] = policies[key] = module(path / 'policy.py', 'policy')
        simulations[key] = module(path / 'sim_env.py', key+'_sim_env')
        desk.SOURCE = Path('model')
        desk.OUT_DIR = Path('.')
    records = {}
    for name in ('holdout.jsonl', 'holdout_iter2.jsonl'):
        for line in (base / name).read_text().splitlines():
            rec = json.loads(line)
            rec.pop('video', None)
            records[str(rec['seed'])] = rec
    assert len(records) == 40
    os.chdir(base)
    return simulations, policies, records


def patch(v, w):
    # Sparse differences in physical model constants for a particular seed.
    assert len(v) == len(w)
    ids = np.flatnonzero(np.frombuffer(v, 'u1') != np.frombuffer(w, 'u1'))
    if not len(ids):
        return b''
    chunks = []
    for part in np.split(ids, np.flatnonzero(np.diff(ids) > 8)+1):
        i, j = int(part[0]), int(part[-1])+1
        chunks.append(struct.pack('<II', i, j-i)+w[i:j])
    return b''.join(chunks)


def splice(v, w):
    # The two compiled models have different lengths. Reuse common spans
    # (meshes and acceleration structures) regardless of their offsets.
    operations = []
    data = bytearray()
    for i in range(0, len(w), 32768):
        block = w[i:i+32768]
        at = v.find(block, max(0, i-4096), i+len(block)+4096)
        if at == -1:
            at = -(len(data)+1)
            data.extend(block)
        if operations and at > 0 and sum(operations[-1]) == at:
            operations[-1][1] += len(block)
        else:
            operations.append([at, len(block)])
    return operations, bytes(data)


def frame(m):
    # Drop only the packed desk artwork after the camera has rendered. Its
    # pixels have no effect on physics. Keep the actual triangle meshes.
    texture = m.tex_data.copy()
    m.tex_data.fill(0)
    raw = np.empty(mj.mj_sizeModel(m), np.uint8)
    mj.mj_saveModel(m, None, raw)
    m.tex_data[:] = texture
    packed = raw.tobytes()
    assert str(Path.cwd()).encode() not in packed
    return packed


def physical(m):
    return {
        'mass': m.body('white_part').mass.tolist(),
        'inertia': m.body('white_part').inertia.tolist(),
        'frictions': {m.geom(i).name: m.geom(i).friction.tolist()
                      for i in range(m.ngeom) if m.geom(i).name.startswith('wp_')},
    }


def spec(m):
    return {
        'limits': m.actuator_ctrlrange.tolist(),
        'bodies': [m.body(i).name for i in range(m.nbody)],
        'geoms': [{'name': m.geom(i).name, 'body': int(m.geom_bodyid[i]),
                   'size': m.geom_size[i].tolist(), 'pos': m.geom_pos[i].tolist(),
                   'quat': m.geom_quat[i].tolist()} for i in range(m.ngeom)]
    }


class Build:
    def __init__(self, folder, compact):
        self.folder = folder
        self.compact = compact
        self.models = {}
        self.rgb = None
        self.params = {'v1': {}, 'v2': {}}
        (folder / 'inputs').mkdir(parents=True, exist_ok=True)

    def save(self, key, label, m, env, pixels):
        buf = frame(m)
        info = self.params[key]
        sha = digest(pixels)
        group = {'model': digest(buf), 'rgb': sha, 'xml': env['xml'],
                 'pair': [digest(p) for p in pixels], 'settings': physical(m)}
        info[label] = group
        if key not in self.models:
            self.models[key] = buf
            info.update(spec(m))
            info['before'] = env['before']
            if key == 'v2':
                info['compact'], encoded = self.compact.pack(m, buf)
                info['payload'] = digest(gzip.decompress(encoded))
                (self.folder / 'robot.bin').write_bytes(encoded)
                self.rgb = pixels.copy()
                (self.folder / 'inputs' / 'camera.bin').write_bytes(
                    gzip.compress(pixels.tobytes(), compresslevel=7, mtime=0))
            else:
                ops, extra = splice(self.models['v2'], buf)
                info['conversion'] = {'ops': ops, 'digest': digest(extra), 'size': len(buf)}
                (self.folder / 'bridge.bin').write_bytes(gzip.compress(extra, mtime=0))
        assert info['before'] == env['before']
        assert info['geoms'] == spec(m)['geoms']
        diff = patch(self.models[key], buf)
        group['delta'] = len(diff)
        other = self.params['v2'][label]['rgb']
        reuse = key == 'v1' and other == sha
        group['reuse'] = reuse
        if not reuse and label != '300' or other != sha:
            diff += (self.rgb ^ pixels).tobytes()
        if diff:
            name = 'inputs/'+label+'-'+key+'.bin'
            (self.folder / name).write_bytes(gzip.compress(diff, compresslevel=6, mtime=0))
            group['file'] = name
        dump(self.folder / 'models.json', self.params)


class Probe:
    """Transparent taps on the XML, native camera and completed 20 ms steps."""
    def __init__(self, sim):
        self.sim = sim
        self.env = {}
        self.rows = []
        self.stages = {}
        self.images = []

    def __enter__(self):
        sim = self.sim
        self.build = sim.desk.build_real_desk_model
        self.step = mj.mj_step
        self.rgb = sim.rgb
        self.serialize = ET.tostring
        sim.desk.build_real_desk_model = self.scene
        sim.rgb = self.image
        mj.mj_step = self.advance
        ET.tostring = self.xml
        return self

    def __exit__(self, *exc):
        self.sim.desk.build_real_desk_model = self.build
        self.sim.rgb = self.rgb
        mj.mj_step = self.step
        ET.tostring = self.serialize

    def xml(self, *args, **kw):
        xml = self.serialize(*args, **kw)
        self.env['xml'] = digest(xml.encode())
        return xml

    def scene(self, seed):
        m, layout = self.build(seed)
        self.m = m
        self.env['before'] = physical(m)
        self.ids = {m.geom(i).name: i for i in range(m.ngeom) if m.geom(i).name}
        self.proxies = {i for k, i in self.ids.items() if k.startswith('wp_')}
        self.part = m.body('white_part').id
        return m, layout

    def image(self, *args):
        for im in self.rgb(*args):
            self.images.append(im.copy())
            yield im

    def advance(self, m, d, nstep):
        result = self.step(m, d, nstep=nstep)
        local = sys._getframe(1).f_locals
        name = local.get('stage', 'park')
        if not self.rows or self.last != name:
            self.stages[len(self.rows)] = name
        self.last = name
        touching = set()
        for a, b in d.contact.geom:
            if a in self.proxies:
                touching.add(int(b))
            if b in self.proxies:
                touching.add(int(a))
        bits = sum((self.ids[n] in touching) << i
                   for i, n in enumerate(('finger', 'jaw', 'target_pad_geom')))
        self.rows.append([*d.ctrl, *d.qpos, *d.qvel, *d.xpos[self.part], *d.xmat[self.part],
                          bits, d.time])
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('initial', type=Path)
    parser.add_argument('final', type=Path)
    parser.add_argument('work', type=Path)
    parser.add_argument('--build', type=Path)
    parser.add_argument('--compact', type=Path, default=HERE.parent / 'mj315' / 'compact.py')
    parser.add_argument('--layouts', default=','.join(LAYOUTS))
    args = parser.parse_args()
    folder = args.work.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    bundle = Build(args.build.resolve(), module(args.compact.resolve(), 'compact')) if args.build else None
    layouts = args.layouts.split(',')
    if bundle:
        assert layouts[0] == '300'
    cv2.setNumThreads(1)
    versions = dict(python=platform.python_version(), machine=platform.machine(),
                    mujoco=mj.__version__, numpy=np.__version__, opencv=cv2.__version__,
                    pillow=PIL.__version__)
    assert (mj.__version__, np.__version__, cv2.__version__, PIL.__version__) == (
        '3.15.0', '2.2.6', '5.1.0', '13.0.0')
    sims, policies, records = install(args.final.resolve(), args.initial.resolve())
    table = {}
    for label in layouts:
        assert label in LAYOUTS
        flip = label.endswith('r')
        seed = int(label.rstrip('r'))
        for geometry in VERSIONS:
            sim = sims[geometry]
            angle = sim.desk.PART_YAW_DEG
            if flip:
                sim.desk.PART_YAW_DEG = angle + 180
            for policy in VERSIONS:
                key = f'{label}-{geometry}-{policy}'
                sim.policy = policies[policy]
                with Probe(sim) as probe:
                    out = sim.episode(seed)
                images = np.stack(probe.images)
                assert images.shape == (2, 540, 960, 3)
                if policy == VERSIONS[0]:
                    rgb = digest(images)
                    if bundle:
                        bundle.save(geometry, label, probe.m, probe.env, images)
                else:
                    assert digest(images) == rgb
                data = np.array(probe.rows, dtype='<f8')
                assert data.shape[1] == 45
                data.tofile(folder / (key+'.bin'))
                observed = data[1:, -2].astype(int)
                row = dict(out=out, frames=len(data)-1, stages=probe.stages,
                           rgb=rgb, trace=digest(data), both=int(np.sum(observed & 3 == 3)))
                if geometry == policy == ('v2' if seed >= 300 else 'v1') and not flip:
                    row['published'] = records[label]
                    row['matches'] = records[label] == out
                table[key] = row
                print(key, 'PASS' if out['passed'] else 'FAIL', out.get('peak'), row['both'],
                      'same as publication' if row.get('matches') else ('diff' if 'matches' in row else ''), flush=True)
                del probe, images, data
                dump(folder / 'native.json', {'versions': versions, 'runs': table})
            sim.desk.PART_YAW_DEG = angle


if __name__ == '__main__':
    main()
