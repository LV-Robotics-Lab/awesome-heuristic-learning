"""Build the browser and native Box2D kernels from the same upstream revision."""
import argparse
import hashlib
import io
import os
from pathlib import Path
import subprocess as sp
import sys
import tarfile
import tempfile

REV = 'ed9d7b04f7099a15984c727dbce46c13abd64409'
HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'docs/lab/classic/box'
FLAGS = ['-O3', '-ffp-contract=off', '-fno-fast-math']


def source(checkout, folder):
    # Do not edit the checkout. Only unpack the pinned upstream tree.
    data = sp.check_output(['git', '-C', checkout, 'archive', REV])
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
        archive.extractall(folder, filter='data')
    math = folder/'Box2D/Common/b2Math.h'
    before = math.read_text()
    call = 's = sinf(angle);\n\t\tc = cosf(angle);'
    assert before.count(call)==2
    new = before.replace('struct b2Rot', (HERE/'rotation.h').read_text()+'\nstruct b2Rot')
    math.write_text(new.replace(call, 'landRotation(angle,s,c);'))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path, help='pybox2d repository containing the 2.3.10 revision')
    p.add_argument('--native', type=Path, help='Build Python bindings into a new directory')
    args = p.parse_args()
    if args.native:
        folder = args.native.resolve()
        folder.mkdir(parents=True, exist_ok=False)
        source(args.checkout, folder)
        flags = ' '.join(FLAGS)
        sp.run([sys.executable, 'setup.py', 'build_ext', '--inplace', '--force'],
               cwd=folder, check=True, env=dict(os.environ, CXXFLAGS=flags, CFLAGS=flags))
        print('Import from',folder/'library')
        return

    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        source(args.checkout,folder)
        settings=folder/'Box2D/Common/b2Settings.h'
        settings.write_text(settings.read_text().replace('#define USE_EXCEPTIONS',
                            '// Standalone C++ build without Python exceptions.'))
        # Inspect an *empty* collision tree at episode boundaries. The
        # friend declaration leaves the algorithm and structure untouched.
        for name in ['b2DynamicTree', 'b2BroadPhase']:
            path=folder/'Box2D/Collision'/(name+'.h')
            src=path.read_text()
            assert src.count('private:')==1
            path.write_text(src.replace('private:', 'private:\n\tfriend struct ResetOrder;'))
        code=sorted(p.relative_to(folder) for p in (folder/'Box2D').rglob('*.cpp'))
        cxx=Path(os.environ['WASI_SDK_PATH']).resolve()/'bin/clang++'
        OUT.mkdir(exist_ok=True,parents=True)
        wasm=OUT/'world.wasm'
        sp.run([cxx,*FLAGS,'-std=c++17','-DNDEBUG','-fno-exceptions','-fno-rtti',
                '-mexec-model=reactor','-Wl,--strip-all','-Wl,--initial-memory=4194304',
                '-I.',*code,HERE/'world.cc','-o',wasm],cwd=folder,check=True)
        wasm.chmod(0o644)
        print(hashlib.sha256(wasm.read_bytes()).hexdigest(), wasm)


if __name__=='__main__':
    main()
