"""Build the MuJoCo reactor with the two unmodified G1 motion forecasts."""
import argparse
import gzip
import hashlib
from pathlib import Path
import subprocess as sp
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1]/"docs/lab/g1nav"
KERNELS = {
    'hl_nav/forecast.cc':'49ce6cecaae4fa29caa442b4668e82dbc2703a84d254ee6378e59e58c2f48443',
    'motion/skills/rollout.cc':'3c06fc76a25a9ba2dfe05c2ed697c6b6c43d92108747d5abef21b6ef62066870'
}


def build(code, mj, ccd, sdk, root, write):
    clang = sdk/'bin/clang'
    assert 'mjVERSION_HEADER 3013000' in (mj/'include/mujoco/mujoco.h').read_text()
    src = [*sorted((mj/'src/engine').glob('*.c')), *sorted((ccd/'src').glob('*.c'))]
    assert len(src) >= 36
    root.mkdir(exist_ok=True, parents=True)
    (root/'ccd').mkdir(exist_ok=True)
    (root/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    flags = ['-O3', '-ffp-contract=off', '-fvisibility=hidden', '-DNDEBUG', '-D_GNU_SOURCE',
             '-D_POSIX_C_SOURCE=200809L', '-I', mj/'src', '-I', mj/'include', '-I', ccd/'src', '-I', root,
             '-msimd128', *[f'-ffile-prefix-map={k}={v}' for k,v in
                             [(mj,'mj'),(ccd,'ccd'),(root,'build'),(code,'source'),(HERE,'nav')]]]
    objects = []
    for name, want in KERNELS.items():
        f = code/'g1nav'/name
        if hashlib.sha256(f.read_bytes()).hexdigest()!=want:
            raise ValueError(f)
        src.append(f)
    for source in [*src, HERE/'world.c']:
        obj = root / (source.stem + '.o')
        assert obj not in objects
        if source.parent == HERE or not obj.exists() or source.stat().st_mtime > obj.stat().st_mtime:
            lang = ['-std=c++17', '-fno-exceptions', '-fno-rtti'] if source.suffix == '.cc' else ['-std=gnu11']
            sp.run([clang, *flags, *lang, '-c', source, '-o', obj], check=True)
        objects.append(obj)
    path = root / 'g1nav.wasm'
    sp.run([sdk/'bin/clang++', '-O3', *objects, '-mexec-model=reactor', '-Wl,--allow-undefined',
            '-Wl,-z,stack-size=4194304', '-Wl,--initial-memory=134217728', '-Wl,--strip-all',
            '-Wl,--export=cost,--export=simulate', '-o', path], check=True)
    body = path.read_bytes()
    print('Reactor',len(body),hashlib.sha256(body).hexdigest())
    target=OUT/'engine.bin'
    if write:
        target.write_bytes(gzip.compress(body,mtime=0))
    else:
        assert gzip.decompress(target.read_bytes())==body


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for key in ['source', 'mujoco', 'libccd', 'wasi']:
        p.add_argument(key, type=Path)
    p.add_argument('--work', type=Path, help='Reuse existing objects only for identical inputs')
    p.add_argument('--write', action='store_true')
    a=p.parse_args()
    OUT.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory() as tmp:
        build(a.source.resolve(), a.mujoco.resolve(), a.libccd.resolve(), a.wasi.resolve(),
              (a.work or Path(tmp)).resolve(), a.write)
