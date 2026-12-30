"""Rebuild a separate Box2D math profile for the stock macOS ARM64 wheel."""
import argparse
import hashlib
import io
import os
from pathlib import Path
import subprocess as sp
import tarfile
import tempfile

HERE = Path(__file__).resolve().parent
WORLD = HERE.parent/'lbg/box2d/world.cc'
WASM = HERE.parents[1]/'docs/lab/koriwalker/world.wasm'
REV = 'ed9d7b04f7099a15984c727dbce46c13abd64409'
SIGNATURE = b'SINCOS32.K1\n'
PROFILE_SIZE = 125243
PROFILE_SHA = 'd10e915dbf49d428dc8772df1cd0bf218b69fa65ff7a0a0097c2354201dbef9c'
FLAGS = ['-I.', '-std=c++17', '-DNDEBUG', '-fno-exceptions', '-fno-rtti', '-O3',
         '-fno-vectorize', '-fno-slp-vectorize', '-fno-fast-math', '-ffp-contract=on']


def sample(folder):
    """Compress sorted runs of equal corrections, each ±1 in one component."""
    exe = folder/'sample'
    sp.run(['clang', '-O3', HERE/'sample.c', '-o', exe], check=True)
    raw = sp.check_output([exe])
    spans = []
    count = 0
    for line in raw.splitlines():
        i, ds, dc = map(int, line.split())
        for axis, d in enumerate((ds, dc)):
            if not d:
                continue
            count += 1
            key = axis*2 + int(d < 0)
            if spans and spans[-1][1]+1 == i and spans[-1][2] == key:
                spans[-1][1] = i
            else:
                spans.append([i, i, key])
    print('Corrections', count, 'intervals', len(spans))
    out = bytearray(SIGNATURE)

    def encode(value):
        assert value >= 0
        while value > 127:
            out.append(128 | (value & 127))
            value >>= 7
        out.append(value)

    prev = (127-13)<<23
    for start, end, key in spans:
        encode(((start-prev)<<3) | (4 if end > start else 0) | key)
        if end > start:
            encode(end-start)
        prev = end
    return bytes(out)


def profile(folder, resample):
    if resample:
        data = sample(folder)
    else:
        # Reuse the platform-independent encoding from the distributed
        # binary on systems without Apple's libSystem. Only these checked
        # numeric corrections are extracted. No executable bytes are run.
        source = WASM.read_bytes()
        start = source.index(SIGNATURE)
        data = source[start:start+PROFILE_SIZE]
    digest = hashlib.sha256(data).hexdigest()
    print('Sine/cosine profile', len(data), digest)
    if len(data) != PROFILE_SIZE or digest != PROFILE_SHA:
        raise ValueError('Math profile differs from the published build')
    (folder/'native.inc').write_text(','.join(map(str, data)) + '\n')


def unpack(folder, checkout):
    data = sp.check_output(['git', '-C', checkout, 'archive', REV, 'Box2D'])
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
        archive.extractall(folder, filter='data')
    math = folder/'Box2D/Common/b2Math.h'
    call = 's = sinf(angle);\n\t\tc = cosf(angle);'
    src = math.read_text()
    assert src.count(call) == 2
    src = src.replace('struct b2Rot', '// Modified for WASI.\nvoid wheelRotation(float,float&,float&);\nstruct b2Rot')
    math.write_text(src.replace(call, 'wheelRotation(angle,s,c);'))
    settings = folder/'Box2D/Common/b2Settings.h'
    settings.write_text(settings.read_text().replace('#define USE_EXCEPTIONS',
                                                      '// Modified for WASI without Python exceptions.'))
    for name in ['b2DynamicTree', 'b2BroadPhase']:
        path = folder/'Box2D/Collision'/(name+'.h')
        src = path.read_text()
        assert src.count('private:') == 1
        path.write_text(src.replace('private:', 'private:\n\tfriend struct ResetOrder; // Classic bridge'))


def build(folder, output):
    cxx = Path(os.environ['WASI_SDK_PATH']).resolve()/'bin/clang++'
    files = sorted(t.relative_to(folder) for t in (folder/'Box2D').rglob('*.cpp'))
    files += [WORLD, HERE/'rotation.cc']
    objects = []
    ll = folder/'body.ll'
    count = 0
    for i, src in enumerate(files):
        obj = folder/f'{i}.o'
        sp.run([cxx, *FLAGS, '-S', '-emit-llvm', src, '-o', ll], cwd=folder, check=True)
        # ARM64 fuses eligible products within expressions. Request that
        # same single rounding on WASI, which lowers llvm.fma to fmaf.
        ir = ll.read_text()
        count += ir.count('@llvm.fmuladd.f32')
        ll.write_text(ir.replace('@llvm.fmuladd.f32', '@llvm.fma.f32'))
        sp.run([cxx, '-O3', '-c', ll, '-o', obj], cwd=folder, check=True)
        objects.append(obj)
    assert count > 0
    product = folder/'world.wasm'
    sp.run([cxx, '-mexec-model=reactor', '-Wl,--strip-all', '-Wl,--threads=1',
            '-Wl,--initial-memory=4194304', *objects, '-o', product], cwd=folder, check=True)
    data = product.read_bytes()
    assert data.count(SIGNATURE) == 1
    output.write_bytes(data)
    output.chmod(0o644)
    print('Kernel', len(data), hashlib.sha256(data).hexdigest())


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path, help=f'pybox2d containing {REV}')
    p.add_argument('--sample', action='store_true', help='regenerate using Apple Silicon macOS')
    p.add_argument('--output', type=Path, default=WASM)
    args = p.parse_args()
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        profile(folder, args.sample)
        unpack(folder, args.checkout)
        build(folder, args.output)


if __name__ == '__main__':
    main()
