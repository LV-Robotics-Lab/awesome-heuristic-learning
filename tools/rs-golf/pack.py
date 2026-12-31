"""Compile four independent robot workcells from the pinned release.

Separate display-only arm triangles from the physics compiler. Verify model
parameters and a native closed loop against the original. No action, scored
outcome or observation from after reset is written to the deployment bundle.
"""
import argparse
import gzip
from hashlib import sha256
from importlib.metadata import distribution
import io
import json
import logging
from pathlib import Path
import struct
import sys
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / 'docs/lab/rs-golf'
sys.path.insert(0, str(HERE))
from native import checked, PIN, TASKS

logging.disable(logging.CRITICAL)
import mujoco as mj
import numpy as np
import robosuite as rs


def digest(data):
    return sha256(data).hexdigest()


def json_bytes(value):
    return json.dumps(value, separators=(',', ':'), allow_nan=False).encode()


def compressed(data):
    stream = io.BytesIO()
    with gzip.GzipFile(filename='', fileobj=stream, mode='wb', mtime=0, compresslevel=8) as f:
        f.write(data)
    return stream.getvalue()


def block(header, data):
    s = json_bytes(header)
    return struct.pack('<I', len(s)) + s + bytes((-len(s)) % 4) + data


def display_mesh(m, i):
    vstart, fstart = m.mesh_vertadr[i], m.mesh_faceadr[i]
    v = m.mesh_vert[vstart:vstart + m.mesh_vertnum[i]].astype('float64')
    f = m.mesh_face[fstart:fstart + m.mesh_facenum[i]]
    low, high = v.min(axis=0), v.max(axis=0)
    step = (high - low) / 65535
    grid = np.rint((v - low) / np.where(step > 0, step, 1)).astype('<u2')
    unique, first, inverse = np.unique(grid, axis=0, return_index=True, return_inverse=True)
    assert len(unique) <= 65535
    order = np.argsort(first)
    remap = np.empty(len(order), '<u2')
    remap[order] = np.arange(len(order))
    vertices, faces = unique[order], remap[inverse[f]]
    error = float(np.linalg.norm(grid * step + low - v, axis=1).max())
    # Difference coding is lossless on 16-bit indices and quantized positions.
    coords = np.diff(vertices.astype('int32'), axis=0, prepend=np.zeros((1, 3), 'int32'))
    indices = np.diff(faces.ravel().astype('int32'), prepend=0)
    out = coords.T.astype('<u2').tobytes() + indices.astype('<u2').tobytes()
    return dict(n=len(vertices), f=len(faces), lo=low.tolist(), step=step.tolist()), out, error


def display(m, meshes):
    draw = []
    for i in range(m.ngeom):
        body = m.body(m.geom_bodyid[i]).name
        # Exclude room walls, the two debugging targets, and disabled props.
        pad = m.geom(i).name in ('gripper0_right_finger1_pad_collision',
                                 'gripper0_right_finger2_pad_collision')
        if body == 'world' and m.geom(i).name != 'floor':
            continue
        if (m.geom_group[i] != 1 and not pad) or body in {'right_eef_target', 'left_eef_target'}:
            continue
        if body.startswith(('Visual', 'RoundNut', 'Bread', 'Cereal', 'Milk')):
            continue
        item = dict(body=int(m.geom_bodyid[i]), name=m.geom(i).name,
                    kind=int(m.geom_type[i]), p=m.geom_pos[i].tolist(), q=m.geom_quat[i].tolist())
        if pad:
            item['pad'] = int(m.geom(i).name.split('finger')[1][0]) - 1
        mi = m.geom_matid[i]
        if mi >= 0:
            item['rgb'] = m.mat_rgba[mi, :3].round(4).tolist()
        if item['kind'] == mj.mjtGeom.mjGEOM_MESH:
            meshid = m.geom_dataid[i]
            key = m.mesh(meshid).name
            if key not in meshes:
                meshes[key] = display_mesh(m, meshid)
            item['mesh'] = key
        else:
            item['size'] = m.geom_size[i].tolist()
        draw.append(item)
    assert sorted(i['pad'] for i in draw if 'pad' in i) == [0, 1]
    return draw


def strip_display(env, assets):
    xml = env.model.get_xml()
    for fn in env._xml_processors:
        xml = fn(xml)
    root = ET.fromstring(xml)
    compiler = root.find('compiler')
    assert compiler.get('inertiagrouprange') == '0 0'
    compiler.attrib.pop('meshdir', None)
    # The legacy nconmax/njmax hints allocate over 1.3 GB *per data*
    # on native MuJoCo. Bound scratch memory only. Abort on any warning.
    size = root.find('size')
    assert size.attrib == {'nconmax': '5000', 'njmax': '5000'}
    size.attrib.clear()
    size.set('memory', '16M')
    omitted = set()
    for parent in root.iter('body'):
        if not parent.get('name', '').startswith(('robot0_', 'fixed_mount0_', 'gripper0_')):
            continue
        for g in parent.findall('geom'):
            if g.get('group') == '1' and g.get('mesh'):
                assert g.get('contype') == g.get('conaffinity') == '0'
                omitted.add(g.get('name'))
                parent.remove(g)
    keep = {g.get('mesh') for g in root.iter('geom') if g.get('mesh')}
    needed = {}
    base = Path(rs.__file__).resolve().parent / 'models/assets'
    for a in root.findall('asset'):
        for x in a.findall('texture'):
            a.remove(x)
        for x in a.findall('material'):
            x.attrib.pop('texture', None)
        for x in a.findall('mesh'):
            if x.get('name') not in keep:
                a.remove(x)
                continue
            p = Path(x.get('file')).resolve()
            name = str(p.relative_to(base))
            key = sha256(name.encode()).hexdigest()[:12] + p.suffix
            content = p.read_bytes()
            assert key not in assets or assets[key] == (name, content)
            assets[key] = (name, content)
            needed[key] = content
            x.set('file', key)
    ET.indent(root)
    xml = ET.tostring(root, encoding='unicode')
    assert '/Users/' not in xml
    reduced = mj.MjModel.from_xml_string(xml, assets=needed)
    return xml, reduced, omitted


def verify_model(m, p, omitted):
    same = ['qpos0', 'qpos_spring', 'body_mass', 'body_inertia', 'body_ipos', 'body_iquat',
            'body_parentid', 'dof_armature', 'dof_damping', 'dof_frictionloss', 'dof_M0',
            'jnt_type', 'jnt_pos', 'jnt_axis', 'jnt_range', 'jnt_solref', 'jnt_solimp',
            'actuator_ctrlrange', 'actuator_gear', 'actuator_gainprm', 'actuator_biasprm',
            'site_pos', 'site_quat', 'sensor_type']
    for field in same:
        assert np.array_equal(getattr(m, field), getattr(p, field)), field
    ids = [i for i in range(m.ngeom) if m.geom(i).name not in omitted]
    assert len(ids) == p.ngeom == m.ngeom - len(omitted)
    fields = ['type', 'bodyid', 'contype', 'conaffinity', 'group', 'pos', 'quat', 'size', 'friction',
              'solref', 'solimp', 'condim', 'margin', 'gap', 'priority', 'solmix', 'rbound']
    for suffix in fields:
        name = 'geom_' + suffix
        assert np.array_equal(getattr(m, name)[ids], getattr(p, name)), name
    return len(same) + len(fields)


def paired(env, p, play):
    # The real env produces torques. The second model consumes exactly the
    # same torques immediately after its own step1 with no state write-back.
    d, a = env.sim.data._data, mj.MjData(p)
    m = env.sim.model._model
    for key in ['body_pos', 'body_quat']:
        getattr(p, key)[:] = getattr(m, key)
    a.qpos[:] = d.qpos
    mj.mj_forward(p, a)
    a.qacc_warmstart[:] = d.qacc_warmstart
    old = env._pre_action

    def run(u, policy_step=False):
        assert np.array_equal(a.qpos, d.qpos) and np.array_equal(a.qvel, d.qvel)
        mj.mj_step1(p, a)
        old(u, policy_step)
        a.ctrl[:] = d.ctrl
        mj.mj_step2(p, a)

    env._pre_action = run
    o = env._get_observations()
    for k in range(500):
        obs = np.concatenate([o['robot0_eef_pos'], o['robot0_eef_quat'],
                              o['robot0_gripper_qpos'], o['object-state']])
        o, *_ = env.step(np.clip(np.asarray(play(obs), np.float64), *env.action_spec))
        assert np.array_equal(a.qpos, d.qpos) and np.array_equal(a.qvel, d.qvel)
        if env._check_success():
            break
    assert not np.any(a.warning.number) and not np.any(d.warning.number)
    return dict(substeps=25 * (k + 1), peakArena=a.maxuse_arena, nativeArena=m.narena, siteArena=p.narena)


def starts(folder, count):
    states, cfg = [], None
    for i in range(count):
        row = json.loads((folder / f'{300000+i}.json').read_text())
        assert row.pop('seed') == 300000 + i
        row.pop('result')
        pose = row.pop('reset')
        bodies = row.pop('static')
        row['extra'] = list(bodies)
        if cfg is None:
            cfg = row
        assert cfg == row
        states.append(pose + [v for part in bodies.values() for v in part])
    values = np.asarray(states, dtype='<f8')
    assert np.isfinite(values).all() and values.shape[0] == count
    cols = np.flatnonzero((values != values[0]).any(axis=0))
    raw = values[:, cols].copy().tobytes()
    cfg.update(defaults=values[0].tolist(), columns=cols.tolist(), count=count)
    return cfg, raw


def build(args):
    files = checked(args.repo)
    index = json.loads(files['results/verified.json'])
    licenses = distribution('robosuite').read_text('licenses/LICENSE')
    assert 'MIT License' in licenses
    output = {'LICENSE': files['LICENSE'], 'LICENSE-robosuite.txt': licenses.encode()}
    data = dict(rev=PIN, programs={}, models={}, bridge=digest((args.output / 'trace.py').read_bytes()))
    checks = {}
    assets, meshes = {}, {}

    def save(name, content):
        output[name + '.bin'] = compressed(content)
        return dict(size=len(content), sha=digest(content))

    for task in TASKS:
        rel = 'tasks/' + task + '.py'
        raw = files[rel]
        assert len(raw) == index[task]['bytes']
        output[task + '.py.txt'] = raw
        data['programs'][task] = dict(path=rel, bytes=len(raw), sha=digest(raw))
        cfg, samples = starts(args.records / task, args.count)
        env = rs.make(task[3:], robots='Panda', has_renderer=False, has_offscreen_renderer=False,
                      use_camera_obs=False, use_object_obs=True, control_freq=20,
                      horizon=500, ignore_done=True, seed=300000)
        try:
            env.reset()
            model = env.sim.model._model
            assert np.array_equal(cfg['defaults'][:model.nq], env.sim.data._data.qpos)
            xml, stripped, omitted = strip_display(env, assets)
            fields = verify_model(model, stripped, omitted)
            draw = display(model, meshes)
            if task == 'rs-Lift':
                original = ' '.join(str(x) for x in model.geom('cube_g0').size)
                assert xml.count('size="' + original + '"') == 2
                xml = xml.replace('size="' + original + '"', 'size="@CUBE@"')
            cfg.update(ngeom=stripped.ngeom, bodies=[model.body(i).name for i in range(model.nbody)],
                       display=draw, xml=xml)
            data['models'][task] = save(task, block(cfg, samples))
            policy = {}
            exec(compile(raw, rel, 'exec'), policy)
            steps = paired(env, stripped, policy['play'])
            checks[task] = dict(fields=fields, original=model.ngeom, retained=stripped.ngeom, **steps)
        finally:
            env.close()

    head, tail, source = {}, bytearray(), {}
    for name, (path, content) in assets.items():
        head[name] = [len(tail), len(content)]
        tail.extend(content)
        source[path] = digest(content)
    data['physics'] = save('meshes', block(head, tail))
    head, tail = {}, bytearray()
    for key, (meta, content, _) in meshes.items():
        head[key] = meta
        tail.extend(content)
    data['visual'] = save('arm', block(head, tail))
    checks['visual'] = dict(vertices=sum(d['n'] for d, _, _ in meshes.values()),
                            triangles=sum(d['f'] for d, _, _ in meshes.values()),
                            maxVertexErrorMetres=max(x for _, _, x in meshes.values()))
    checks['meshSources'] = source
    output['fixtures.js'] = (b'// Generated by tools/rs-golf/pack.py. Reset parameters and file digests.\n'
                             b'export const fixtures=' + json_bytes(data) + b';\n')
    if args.report:
        args.report.write_text(json.dumps(checks, indent=2) + '\n')
    for name, content in output.items():
        p = args.output / name
        if args.write:
            p.write_bytes(content)
        elif name.endswith('.bin'):
            assert gzip.decompress(content) == gzip.decompress(p.read_bytes()), name
        else:
            assert content == p.read_bytes(), name
    print(checks['visual'], sum(map(len, output.values())), 'bytes')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('repo', type=Path)
    cli.add_argument('records', type=Path)
    cli.add_argument('--report', type=Path)
    cli.add_argument('--output', type=Path, default=LAB)
    cli.add_argument('--write', action='store_true')
    cli.add_argument('--count', type=int, default=500)
    args = cli.parse_args()
    assert 1 <= args.count <= 500
    build(args)
