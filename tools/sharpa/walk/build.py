"""Build the walking scene and two single-threaded MuJoCo 3.6 WASM modules.

Run after tools/sharpa/build.py if rebuilding from an empty assets directory.
The two tasks share the original Sharpa meshes, not model or solver state.
"""
import argparse
import gzip
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'docs/lab/sharpa/walk'
SPEC = importlib.util.spec_from_file_location('engine', HERE.parents[1] / 'mj36/build.py')
engine = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(engine)
SOURCE = json.loads((HERE / 'sources.json').read_bytes())
BASE = '4a673713b10c00869a7b63678e05cb81491a4a7bf931ad570812e92380716bdb'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def pack(name, data):
    with (OUT / name).open('wb') as f, gzip.GzipFile(
        fileobj=f, filename='', mode='wb', mtime=0
    ) as gz:
        gz.write(data)
    print(name, len(data), (OUT / name).stat().st_size, sha(data))
    return sha(data)


def compile_wasm(cc, mj, ccd, temp):
    engine.unpack(temp / 'mj', mj, engine.MUJOCO,
                  ['src/engine', 'src/thread', 'include', 'LICENSE'])
    engine.unpack(temp / 'ccd', ccd, engine.CCD, ['src', 'BSD-LICENSE'])
    (temp / 'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    objects = []
    for src in [*sorted(temp.glob('mj/src/engine/*.c')),
                *sorted(temp.glob('ccd/src/*.c')), HERE / 'walk.c']:
        target = temp / (src.stem + '.o')
        if target in objects:
            raise ValueError(src.name)
        mode = 'off' if src.name == 'walk.c' else 'on'
        ir = subprocess.check_output([
            cc, '-std=c11', '-O3', '-ffp-contract=' + mode, '-fvisibility=hidden',
            '-DNDEBUG', '-D_GNU_SOURCE', '-D_POSIX_C_SOURCE=200809L', '-Imj/src',
            '-Imj/include', '-Iccd/src', '-I.', '-I' + str(engine.HERE), '-S',
            '-emit-llvm', '-o', '-', src
        ], cwd=temp)
        subprocess.run([cc, '-O3', '-ffp-contract=off', '-c', '-x', 'ir', '-', '-o', target],
                       input=ir.replace(b'llvm.fmuladd.', b'llvm.fma.'), check=True, cwd=temp)
        objects.append(target)
    for kind in ['scalar', 'fused']:
        extra = [] if kind == 'scalar' else [
            HERE.parents[1] / 'mj315/fused.c', '-msimd128', '-mrelaxed-simd', '-Wl,--wrap=fma'
        ]
        exe = temp / 'walk.wasm'
        subprocess.run([cc, '-O3', *objects, *extra, '-mexec-model=reactor',
                        '-Wl,--allow-undefined', '-Wl,--threads=1', '-Wl,-z,stack-size=2097152',
                        '-Wl,--initial-memory=67108864', '-Wl,--strip-all', '-o', exe],
                       check=True)
        pack(kind + '.bin', exe.read_bytes())


def share_mesh_bytes(mjb):
    """Reuse byte-identical runs in the already published 3.6 cube-lift MJB."""
    base = gzip.decompress((OUT.parent / 'scene.bin').read_bytes())
    if sha(base) != BASE:
        raise ValueError('The original Sharpa cube-lift scene changed')
    chunk = 65536
    spans = []
    delta = bytearray()
    start = stop = 0
    while start + chunk <= len(mjb):
        block = mjb[start:start + chunk]
        source = base.find(block) if block.count(0) < 0.99 * chunk else -1
        if source == -1:
            start += chunk
            continue
        lo, hi = 0, min(start - stop, source)
        while hi > lo:
            i = (hi + lo + 1) // 2
            if base[source-i:source] == mjb[start-i:start]:
                lo = i
            else:
                hi = i - 1
        start -= lo
        source -= lo
        lo, hi = chunk, min(len(base) - source, len(mjb) - start)
        while hi > lo:
            i = (hi + lo + 1) // 2
            if base[source:source+i] == mjb[start:start+i]:
                lo = i
            else:
                hi = i - 1
        delta.extend(mjb[stop:start])
        spans.append([start, source, lo])
        start = stop = start + lo
    delta.extend(mjb[stop:])
    restored = bytearray()
    offset = 0
    for pos, at, count in spans:
        n = pos - len(restored)
        restored.extend(delta[offset:offset+n])
        restored.extend(base[at:at+count])
        offset += n
    restored.extend(delta[offset:])
    if restored != mjb:
        raise ValueError('Shared mesh round trip failed')
    pack('ground.bin', delta)
    return dict(size=len(mjb), sha256=sha(mjb), spans=spans)


def prepare(src, temp):
    import mujoco as mj
    import numpy as np
    if (mj.__version__, np.__version__) != ('3.6.0', '1.26.4'):
        raise ValueError('Use mujoco==3.6.0 numpy==1.26.4')
    for name, expect in SOURCE.items():
        if name.startswith(('meshes/', 'scene.xml', 'LICENSE', 'NOTICE', 'Apache')):
            if sha((src / name).read_bytes()) != expect:
                raise ValueError(name)
    for name in ['LICENSE.txt', 'NOTICE.txt', 'Apache-2.0.txt']:
        # The same copyright and license files apply to the shared Sharpa geometry.
        if (src / name).read_text() != (OUT.parent / name).read_text():
            raise ValueError(name)
    model = mj.MjModel.from_xml_path(str(src / 'scene.xml'))
    if (model.nq, model.nv, model.nu, model.opt.timestep) != (29, 28, 22, .001):
        raise ValueError('Unexpected hand model')
    mj.mj_saveModel(model, str(temp / 'walk.mjb'))
    shared = share_mesh_bytes((temp / 'walk.mjb').read_bytes())
    shapes, meshes = [], {}
    for i in range(model.ngeom):
        if model.geom_group[i] != 1:
            continue
        key = int(model.geom_dataid[i])
        if key < 0:
            raise ValueError('Expected a visual mesh')
        meshes[key] = [int(model.mesh_vertnum[key]), int(model.mesh_facenum[key])]
        material = model.geom_matid[i]
        color = model.geom_rgba[i] if material < 0 else model.mat_rgba[material]
        shapes.append(dict(i=i, mesh=key, color=color.tolist()))
    visual = dict(shapes=shapes, meshes=meshes, shared=shared,
                  names=[model.body(i).name for i in range(model.nbody)])
    (OUT / 'geometry.json').write_text(json.dumps(visual, separators=(',', ':')) + '\n')


def digests():
    table = {}
    for name in ['geometry.json', 'bridge.py.txt', 'ground.bin', 'scalar.bin', 'fused.bin']:
        raw = (OUT / name).read_bytes()
        table[name] = sha(gzip.decompress(raw) if name.endswith('.bin') else raw)
    (OUT / 'digests.js').write_text('export const hashes=' + json.dumps(table, indent=2) + ';\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--mujoco', type=Path)
    parser.add_argument('--ccd', type=Path)
    parser.add_argument('--cc', default='clang')
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        prepare(args.source, Path(temp))
        if args.mujoco and args.ccd:
            compile_wasm(args.cc, args.mujoco, args.ccd, Path(temp))
        digests()
