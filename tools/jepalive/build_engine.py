"""Compile the upstream 3.4.0 engine as a single-thread WebAssembly reactor."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import subprocess as sp
import tarfile
import tempfile

MUJOCO = 'e55fff5dea6f1d5dd7963ca52eecc41d05ad0922'
LIBCCD = '7931e764a19ef6b21b443376c699bbc9c6d4fba8'
HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/jepalive'


def unpack(root, repo, revision, paths):
    data = sp.check_output(['git', '-C', repo, 'archive', revision, *paths])
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
        archive.extractall(root, filter='data')


def build(cc, mj, ccd, tmp, out):
    out.mkdir(exist_ok=True, parents=True)
    unpack(tmp / 'mj', mj, MUJOCO, ['src/engine', 'src/thread', 'include', 'LICENSE'])
    unpack(tmp / 'ccd', ccd, LIBCCD, ['src', 'BSD-LICENSE'])
    (out / 'LICENSE-MuJoCo.txt').write_bytes((tmp / 'mj/LICENSE').read_bytes())
    (out / 'LICENSE-libccd.txt').write_bytes((tmp / 'ccd/BSD-LICENSE').read_bytes())
    (tmp / 'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    objects = []
    sources = [*sorted(tmp.glob('mj/src/engine/*.c')), *sorted(tmp.glob('ccd/src/*.c')),
               HERE / 'world.c']
    for src in sources:
        obj = tmp / (src.stem + '.o')
        assert obj not in objects
        # Native arm64 uses single-rounding multiply-add within expressions.
        ir = sp.check_output([cc, '-std=c11', '-O3', '-ffp-contract=on',
                              '-fvisibility=hidden', '-DNDEBUG', '-D_GNU_SOURCE',
                              '-D_POSIX_C_SOURCE=200809L', '-Imj/src', '-Imj/include',
                              '-Iccd/src', '-I.', '-S', '-emit-llvm', '-o', '-', src], cwd=tmp)
        sp.run([cc, '-O3', '-ffp-contract=off', '-c', '-x', 'ir', '-', '-o', obj],
               input=ir.replace(b'llvm.fmuladd.', b'llvm.fma.'), check=True, cwd=tmp)
        objects.append(obj)
    hashes = {}
    for variant in ('engine', 'fused'):
        binary = tmp / (variant + '.wasm')
        extra = [] if variant == 'engine' else [HERE / 'fused.c', '-msimd128',
                  '-mrelaxed-simd', '-Wl,--wrap=fma']
        sp.run([cc, '-O3', *objects, *extra, '-mexec-model=reactor',
                '-Wl,--threads=1', '-Wl,--allow-undefined', '-Wl,-z,stack-size=2097152',
                '-Wl,--initial-memory=50331648', '-Wl,--strip-all',
                '-o', binary], check=True, cwd=tmp)
        data = binary.read_bytes()
        hashes[variant] = hashlib.sha256(data).hexdigest()
        with (out / (variant + '.bin')).open('wb') as stream:
            with gzip.GzipFile(filename='', mode='wb', fileobj=stream, mtime=0) as z:
                z.write(data)
        print(variant, len(data), hashes[variant])
    (out / 'engine.json').write_text(json.dumps(hashes, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('sdk', type=Path)
    parser.add_argument('mujoco', type=Path)
    parser.add_argument('libccd', type=Path)
    parser.add_argument('--out', type=Path, default=OUT)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        build(args.sdk.resolve() / 'bin/clang', args.mujoco, args.libccd, Path(tmp), args.out)
