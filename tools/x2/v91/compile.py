"""Link the pinned MuJoCo 3.11.0 engine and both whole-body kernels into an isolated WASI reactor."""
import argparse
import gzip
import hashlib
from pathlib import Path
import json
import re
import subprocess as sp
from tempfile import TemporaryDirectory

from portable import estimator, check_sources

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'docs/lab/x2/v91'
FUNCTIONS = {
    'estimator': ['estimate','f','local_run','local_align_yaw','local_imu_velocity','local_lim','local_interrupted',
                  'up','observe','solve'],
    'plan': ['drive','transfer','run','momentum','support','advance','backward','tick','replay',
             'flow','solve','transport','palms','invalidate','support_load','bound','linearize'],
}


def traced(src, group):
    # Record actual function entry and return, without instrumenting inner vector loops.
    offset = 0 if group == 'estimator' else len(FUNCTIONS['estimator'])
    for i, name in enumerate(FUNCTIONS[group]):
        reg = r'^(?:static (?:inline |__attribute__\(\(noinline\)\) )?)?(?:int|f64|void) ' + name + r'\([^{};]+\) \{'
        src, n = re.subn(reg, lambda m: m[0] + '\n    WATCH(' + str(1 + i + offset) + ');', src, flags=re.M)
        if n != 1:
            raise ValueError((group, name, n))
    # The floating-point pragma must remain first in the block.
    return re.sub(r'(    WATCH\(\d+\);)\n(#pragma clang fp [^\n]+)', r'\2\n\1', src)


def build(code, mj, ccd, sdk, root, engine_only):
    check_sources(code)
    clang = sdk / 'bin/clang'
    src = [*sorted((mj/'src/engine').glob('*.c')), *sorted((ccd/'src').glob('*.c'))]
    assert len(src) >= 36
    root.mkdir(exist_ok=True, parents=True)
    (root/'ccd').mkdir(exist_ok=True)
    (root/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    flags = ['-O3', '-ffp-contract=off', '-fvisibility=hidden', '-std=gnu11', '-DNDEBUG', '-D_GNU_SOURCE',
             '-D_POSIX_C_SOURCE=200809L', '-I', mj/'src', '-I', mj/'include', '-I', ccd/'src', '-I', root,
             '-I', HERE.parent, '-msimd128', '-ffile-prefix-map=' + str(mj) + '=mj',
             '-ffile-prefix-map=' + str(ccd) + '=ccd', '-ffile-prefix-map=' + str(root) + '=build']
    objects = []

    def compile_one(source, extra=()):
        obj = root / (source.stem + '.o')
        assert obj not in objects
        if extra or source.name == 'world.c' or not obj.exists() or source.stat().st_mtime > obj.stat().st_mtime:
            sp.run([clang, *flags, *extra, '-c', source, '-o', obj], check=True)
        objects.append(obj)

    for f in src:
        compile_one(f)
    if engine_only:
        return
    folder = code/'controllers/x2'
    for stem, suffix in (('estimator','0'), ('estimator','1'), ('plan','')):
        src = (folder / (stem + '.c')).read_text()
        src = src.replace('clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t);', 'controller_clock(&t);')
        if stem == 'plan':
            # Mark the estimate and planner return path with a read-only tap.
            assert src.count('if (lag!=-90') == 1
            src = src.replace('if (lag!=-90', 'extern void note_lag(int); note_lag(lag);\n\tif (lag!=-90')
            src = traced(src,stem)
        else:
            src = traced(estimator(src),stem)
            src = src.replace('int f(', 'static int f(').replace('int estimate(', 'int estimate' + suffix + '(')
            src = '#define PALMS ' + suffix + '\n' + src
        out = root / (stem + suffix + '.c')
        out.write_text('#include "trace.h"\n' + src)
        compile_one(out, ['-ffast-math', '-ffp-contract=off'])
    compile_one(HERE/'world.c')
    path = root / 'tracker.wasm'
    sp.run([clang, '-O3', *objects, '-mexec-model=reactor', '-Wl,--allow-undefined',
            '-Wl,-z,stack-size=4194304', '-Wl,--initial-memory=134217728', '-Wl,--strip-all',
            '-Wl,--export=linearize',
            '-o', path], check=True)
    mapping = [''] + [module + '.' + name.removeprefix('local_') for module, names in FUNCTIONS.items() for name in names]
    body = path.read_bytes()
    (OUT/'tracker.bin').write_bytes(gzip.compress(body, mtime=0))
    manifest = dict(functions=mapping, size=len(body), sha=hashlib.sha256(body).hexdigest())
    (OUT/'kernel.js').write_text('export const kernel = ' + json.dumps(manifest, separators=(',', ':')) + ';\n')
    print('tracker', path.stat().st_size, hashlib.sha256(path.read_bytes()).hexdigest())


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    for key in ['code', 'mujoco', 'libccd', 'wasi']:
        p.add_argument(key, type=Path)
    p.add_argument('--work', type=Path, help='reuse engine objects from the same pinned source and compiler')
    p.add_argument('--engine-only', action='store_true')
    a = p.parse_args()
    with TemporaryDirectory() as tmp:
        build(a.code.resolve(), a.mujoco.resolve(), a.libccd.resolve(), a.wasi.resolve(),
              (a.work or Path(tmp)).resolve(), a.engine_only)
