"""Link the pinned MuJoCo 3.11.0 engine and both whole-body kernels into an isolated WASI reactor."""
import argparse
import gzip
import hashlib
from pathlib import Path
import json
import re
import subprocess as sp
from tempfile import TemporaryDirectory

import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from portable import estimator
from native import validate, ROBOTS

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'docs/lab/x2/cross'
FUNCTIONS = {
    'estimator': ['f', 'local_imu_velocity', 'local_align_yaw', 'local_lim', 'solve', 'observe', 'up'],
    'plan': ['run', 'advance', 'backward', 'linearize', 'tick', 'replay', 'support', 'bound', 'momentum', 'transport', 'low_support', 'rescale'],
}


def traced(src, group):
    # Record actual function entry and return, without instrumenting inner vector loops.
    offset = 0 if group == 'estimator' else len(FUNCTIONS['estimator'])
    for i, name in enumerate(FUNCTIONS[group]):
        reg = r'^(?:static (?:inline )?)?(?:int|double|void) ' + name + r'\([^{};]+\) \{'
        src, n = re.subn(reg, lambda m: m[0] + '\n    WATCH(' + str(1 + i + offset) + ');', src, flags=re.M)
        if n != 1:
            raise ValueError((group, name, n))
    # The floating-point pragma must remain first in the block.
    return re.sub(r'(    WATCH\(\d+\);)\n(#pragma clang fp reassociate\(off\))', r'\2\n\1', src)


def build(code, mj, ccd, sdk, root, write):
    validate(code)
    clang = sdk / 'bin/clang'
    src = [*sorted((mj/'src/engine').glob('*.c')), *sorted((ccd/'src').glob('*.c'))]
    assert len(src) >= 36
    root.mkdir(exist_ok=True, parents=True)
    (root/'ccd').mkdir(exist_ok=True)
    (root/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    flags = ['-O3', '-ffp-contract=off', '-fvisibility=hidden', '-std=gnu11', '-DNDEBUG', '-D_GNU_SOURCE',
             '-D_POSIX_C_SOURCE=200809L', '-I', mj/'src', '-I', mj/'include', '-I', ccd/'src', '-I', root,
             '-I', HERE.parent, '-I', code/'controller', '-msimd128', '-ffile-prefix-map=' + str(mj) + '=mj',
             '-ffile-prefix-map=' + str(ccd) + '=ccd', '-ffile-prefix-map=' + str(root) + '=build']
    objects = []

    def compile_one(source, extra=()):
        obj = root / (source.stem + '.o')
        assert obj not in objects
        if extra or not obj.exists() or source.stat().st_mtime > obj.stat().st_mtime:
            sp.run([clang, *flags, *extra, '-c', source, '-o', obj], check=True)
        objects.append(obj)

    for f in src:
        compile_one(f)
    folder = code/'controller'
    for module in ('estimator','plan'):
        src = (folder / (module + '.c')).read_text()
        if module == 'estimator':
            src = estimator(src)
        else:
            src = src.replace('clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t);', 'controller_clock(&t);')
        (root/(module+'.c')).write_text('#include "trace.h"\n' + traced(src, module))
    mapping = [''] + [module + '.' + name.removeprefix('local_') for module,names in FUNCTIONS.items() for name in names]
    kernels = {}
    manifest = {'functions': mapping, 'robots': {}, 'variants': kernels}
    base = len(objects)
    for robot in ROBOTS:
        table=json.loads((code/'robots'/robot/'robot.json').read_bytes())
        nv=len(table['joints'])+6
        driven=nv-6-len(table['passive'])
        key=f'{nv}-{driven}'
        manifest['robots'][robot]=key
        if key in kernels:
            continue
        del objects[base:]
        for stem in ('estimator','plan'):
            compile_one(root/(stem+'.c'), ['-ffast-math', '-ffp-contract=off', f'-DV={nv}', f'-DU={driven}'])
        compile_one(HERE/'world.c', [f'-DKERNEL_V={nv}'])
        path = root / 'tracker.wasm'
        sp.run([clang, '-O3', *objects, '-mexec-model=reactor', '-Wl,--allow-undefined',
                '-Wl,-z,stack-size=4194304', '-Wl,--initial-memory=134217728', '-Wl,--strip-all',
                '-Wl,--export=f,--export=filter_size,--export=work_size,--export=robot_size,--export=run',
                '-o', path], check=True)
        body = path.read_bytes()
        target=OUT/('kernel-'+key+'.bin')
        if write:
            target.write_bytes(gzip.compress(body, mtime=0))
        else:
            assert gzip.decompress(target.read_bytes())==body, key
        kernels[key]=dict(size=len(body), sha=hashlib.sha256(body).hexdigest())
        print(key, len(body), kernels[key]['sha'],flush=True)
    index='export const kernel = ' + json.dumps(manifest, separators=(',', ':')) + ';\n'
    if write:
        (OUT/'kernel.js').write_text(index)
    else:
        assert (OUT/'kernel.js').read_text()==index


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    for key in ['source', 'mujoco', 'libccd', 'wasi']:
        p.add_argument(key, type=Path)
    p.add_argument('--work', type=Path, help='reuse engine objects from identical source and compiler')
    p.add_argument('--write', action='store_true')
    a = p.parse_args()
    OUT.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory() as tmp:
        build(a.source.resolve()/'code_cross', a.mujoco.resolve(), a.libccd.resolve(), a.wasi.resolve(),
              (a.work or Path(tmp)).resolve(), a.write)
