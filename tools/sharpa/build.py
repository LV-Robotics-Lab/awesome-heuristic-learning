"""Build the isolated MuJoCo 3.6.0 module and the unchanged Sharpa scene."""
import argparse
import gzip
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess as sp
import tempfile

HERE = Path(__file__).resolve().parent
BIND = HERE.parent / 'mj36'
OUT = HERE.parents[1] / 'docs/lab/sharpa'
spec = importlib.util.spec_from_file_location('engine36', BIND/'build.py')
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)
REVISION = '0c7969c8bd571cc1c5305c88cf6ad5ab9a3c2b59'
DIGESTS = {
    'environment.json': '60715cee0f059f95ec883809da7e7410dda37c2c3eecc258511e089cfd274ea6',
    'experiments/201/policy.py': '8067620a4f3b8561e098a769cc3f4ab7ed38a61c65336685c94395fce5f651ae',
    'freeze/nominal/policy.py': 'd032105cdf81405aecd5577a44559372207bcfbaa1eff39561b2b2ded9f5e3f4',
    'experiments/final/trajectory.npz': '8ed9e9a5f346fc58defef2d7f2912094117f4c562a9f955a9c207cb39d189d57',
    'experiments/201/trajectory.npz': '5c8a4aaadbdb97a51a6edc985aed04cdd02acffc7ac3faa913d9554448150884',
}


def check(path, sha):
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f'Unexpected digest for {path}')


def verify(src):
    for f, sha in DIGESTS.items():
        check(src/f, sha)
    for f, sha in json.loads((src/'environment.json').read_bytes())['sha256'].items():
        check(src/f, sha)


def pack(name, raw, compress=True):
    OUT.mkdir(parents=True, exist_ok=True)
    dest = OUT/name
    if compress:
        with dest.open('wb') as f, gzip.GzipFile(fileobj=f, filename='', mode='wb', mtime=0) as z:
            z.write(raw)
    else:
        dest.write_bytes(raw)
    print(name, len(raw), hashlib.sha256(raw).hexdigest())


def build(cc, mj, ccd, temp):
    engine.unpack(temp/'mj', mj, engine.MUJOCO, ['src/engine', 'src/thread', 'include', 'LICENSE'])
    engine.unpack(temp/'ccd', ccd, engine.CCD, ['src', 'BSD-LICENSE'])
    (temp/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    obj = []
    for src in [*sorted(temp.glob('mj/src/engine/*.c')), *sorted(temp.glob('ccd/src/*.c')), HERE/'wave.c']:
        target = temp/(src.stem+'.o')
        assert target not in obj
        contract = 'off' if src.name == 'wave.c' else 'on'
        ir = sp.check_output([cc, '-std=c11', '-O3', '-ffp-contract='+contract, '-fvisibility=hidden',
                             '-DNDEBUG', '-D_GNU_SOURCE', '-D_POSIX_C_SOURCE=200809L', '-Imj/src',
                             '-Imj/include', '-Iccd/src', '-I.', '-I'+str(BIND),
                             '-S', '-emit-llvm', '-o', '-', src], cwd=temp)
        sp.run([cc, '-O3', '-ffp-contract=off', '-c', '-x', 'ir', '-', '-o', target],
               input=ir.replace(b'llvm.fmuladd.', b'llvm.fma.'), check=True, cwd=temp)
        obj.append(target)
    # Use WASI trig throughout. Neither build enables fast-math.
    for variant in ('scalar', 'fused'):
        extra = [] if variant == 'scalar' else [
            HERE.parent/'mj315/fused.c', '-msimd128', '-mrelaxed-simd', '-Wl,--wrap=fma']
        exe = temp/'wave.wasm'
        sp.run([cc, '-O3', *obj, *extra, '-mexec-model=reactor', '-Wl,--allow-undefined',
                '-Wl,-z,stack-size=2097152', '-Wl,--initial-memory=67108864', '-Wl,--strip-all',
                '-o', exe], check=True)
        pack(variant+'.bin', exe.read_bytes())


def prepare(src, temp):
    import mujoco as mj
    import numpy as np
    assert (mj.__version__, np.__version__) == ('3.6.0', '1.26.4')
    verify(src)
    m = mj.MjModel.from_xml_path(str(src/'scene.xml'))
    assert m.nu == 22 and m.nq == 36 and m.nv == 34 and m.opt.timestep == .001
    data = temp/'scene.mjb'
    mj.mj_saveModel(m, str(data))
    pack('scene.bin', data.read_bytes())
    shapes, meshes, hands = [], {}, {}
    for i in range(m.ngeom):
        g = m.geom(i)
        body = m.body(int(m.geom_bodyid[i])).name
        if m.geom_group[i] == 3:
            hands[i] = body
        if m.geom_group[i] == 3 or m.geom_type[i] == 0:
            continue
        key = int(m.geom_dataid[i])
        if key >= 0:
            meshes[key] = [int(m.mesh_vertnum[key]), int(m.mesh_facenum[key])]
        material = m.geom_matid[i]
        rgba = m.geom_rgba[i] if material < 0 else m.mat_rgba[material]
        shapes.append(dict(i=i, type=int(m.geom_type[i]), body=body, name=g.name, mesh=key,
                           size=m.geom_size[i].tolist(), color=rgba.tolist()))
    visual = dict(cube=m.geom('cube').id, table=m.geom('table').id, hands=hands,
                  labels=[m.actuator(i).name for i in range(m.nu)], shapes=shapes, meshes=meshes)
    pack('geometry.json', json.dumps(visual, separators=(',', ':')).encode(), False)
    for name, origin in [('479','freeze/nominal'), ('201','experiments/201')]:
        pack(name+'.py.txt', (src/origin/'policy.py').read_bytes(), False)
    for f in ['LICENSE.txt','NOTICE.txt','Apache-2.0.txt']:
        (OUT/f).write_bytes((src/f).read_bytes())


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path)
    ap.add_argument('--mujoco', type=Path)
    ap.add_argument('--ccd', type=Path)
    ap.add_argument('--cc', default='clang')
    args = ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        prepare(args.source, folder)
        if args.mujoco and args.ccd:
            build(args.cc, args.mujoco, args.ccd, folder)
