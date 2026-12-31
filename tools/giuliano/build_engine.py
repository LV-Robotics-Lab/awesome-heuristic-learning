"""Compile the upstream 3.3.7 engine as a single-thread WebAssembly reactor."""
import argparse
import gzip
import hashlib
from pathlib import Path
import subprocess as sp
import tempfile

MUJOCO = 'f1d45bd5422c74beddfb0d1deb590a02583d21de'
LIBCCD = '7931e764a19ef6b21b443376c699bbc9c6d4fba8'
HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/giuliano'


def unpack(root, repo, revision, paths):
    # Sparse source checkouts should only have to read the requested blobs.
    files = sp.check_output(['git','-C',repo,'ls-tree','-r',revision,*paths],text=True)
    for entry in files.splitlines():
        info, rel = entry.split('\t')
        dest = root / rel
        assert dest.resolve().is_relative_to(root.resolve())
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(sp.check_output(['git','-C',repo,'cat-file','blob',info.split()[-1]]))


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
        # Use ordinary WebAssembly binary64 operations without implicit fused arithmetic.
        sp.run([cc,'-std=c11','-O3','-ffp-contract=off','-fvisibility=hidden',
                '-DNDEBUG','-D_GNU_SOURCE','-D_POSIX_C_SOURCE=200809L',
                '-Imj/src','-Imj/include','-Iccd/src','-I.','-c',src,'-o',obj],
               check=True, cwd=tmp)
        objects.append(obj)
    binary = tmp / 'engine.wasm'
    sp.run([cc,'-O3',*objects,'-mexec-model=reactor','-Wl,--threads=1',
            '-Wl,--allow-undefined','-Wl,-z,stack-size=2097152',
            '-Wl,--initial-memory=50331648','-Wl,--strip-all',
            '-o',binary],check=True,cwd=tmp)
    data = binary.read_bytes()
    with (out/'engine.bin').open('wb') as stream:
        with gzip.GzipFile(filename='',mode='wb',fileobj=stream,mtime=0) as z:
            z.write(data)
    print(len(data),hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('sdk', type=Path)
    parser.add_argument('mujoco', type=Path)
    parser.add_argument('libccd', type=Path)
    parser.add_argument('--out', type=Path, default=OUT)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        build(args.sdk.resolve() / 'bin/clang', args.mujoco, args.libccd, Path(tmp), args.out)
