"""Rebuild the single-thread, double-precision MuJoCo solver used in the lab."""
import argparse
import gzip
import hashlib
import io
from pathlib import Path
import subprocess as sp
import tarfile
import tempfile

MUJOCO = '3cada28be775682d226d5cfcb5a12e0def56e6a5'
CCD = '7931e764a19ef6b21b443376c699bbc9c6d4fba8'
HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/vendor/mj36'


def unpack(folder, repo, sha, paths):
    data = sp.check_output(['git', '-C', repo, 'archive', sha, *paths])
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as archive:
        archive.extractall(folder, filter='data')


def write(name, data):
    dst = OUT/name
    dst.parent.mkdir(parents=True, exist_ok=True)
    print(name, len(data), hashlib.sha256(data).hexdigest())
    with dst.open('wb') as stream:
        with gzip.GzipFile(filename='', mode='wb', fileobj=stream, mtime=0) as z:
            z.write(data)


def build(cc, engine, libccd, folder):
    unpack(folder/'mj', engine, MUJOCO, ['src/engine', 'src/thread', 'include', 'LICENSE'])
    unpack(folder/'ccd', libccd, CCD, ['src', 'BSD-LICENSE'])
    (folder/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    objects = []
    for src in [*sorted(folder.glob('mj/src/engine/*.c')), *sorted(folder.glob('ccd/src/*.c')),
                HERE/'world.c', HERE/'trig.c', HERE/'plan.c']:
        obj = folder/(src.stem + '.o')
        assert obj not in objects
        # Native Apple arm64 builds contract multiplies inside expressions.
        # Lower those marked operations to a true FMA even without wasm SIMD.
        mode = 'off' if src.parent == HERE else 'on'
        ir = sp.check_output([cc, '-std=c11', '-O3', f'-ffp-contract={mode}', '-fvisibility=hidden',
                              '-DNDEBUG', '-D_GNU_SOURCE', '-D_POSIX_C_SOURCE=200809L', '-Imj/src',
                              '-Imj/include', '-Iccd/src', '-I.', '-S', '-emit-llvm', '-o', '-', src],
                             cwd=folder)
        sp.run([cc, '-O3', '-ffp-contract=off', '-c', '-x', 'ir', '-', '-o', obj],
               check=True, input=ir.replace(b'llvm.fmuladd.', b'llvm.fma.'), cwd=folder)
        objects.append(obj)
    alternate=objects.pop()
    assert alternate.stem=='plan'
    result = folder/'engine.wasm'
    sp.run([cc, '-O3', *objects, '-mexec-model=reactor', '-Wl,--allow-undefined',
            '-Wl,-z,stack-size=2097152', '-Wl,--initial-memory=33554432', '-Wl,--strip-all',
            '-Wl,--wrap=sin,--wrap=cos', '-o', result], check=True)
    write('engine.bin', result.read_bytes())
    # The planning module also accepts mjSTATE_FULLPHYSICS for an isolated
    # batch of five substeps. Its drawing world uses the unmodified engine.
    # A trial action can carry a hinge beyond the ordinary gait's range.
    # Use quadrant reduction for these imagined positions.
    wide = folder/'wide.o'
    sp.run([cc, '-std=c11', '-O3', '-ffp-contract=off', '-DMJ_WIDE_HINGES',
            '-fvisibility=hidden', '-c', HERE/'trig.c', '-o', wide], check=True)
    objects[objects.index(folder/'trig.o')] = wide
    objects[objects.index(folder/'world.o')] = alternate
    sp.run([cc, '-O3', *objects, '-mexec-model=reactor', '-Wl,--allow-undefined',
            '-Wl,-z,stack-size=2097152', '-Wl,--initial-memory=33554432', '-Wl,--strip-all',
            '-Wl,--wrap=sin,--wrap=cos', '-o', result], check=True)
    write('plan.bin', result.read_bytes())
    fused = HERE.parent/'mj315/fused.c'
    sp.run([cc, '-O3', *objects, fused, '-msimd128', '-mrelaxed-simd', '-Wl,--wrap=fma',
            '-mexec-model=reactor', '-Wl,--allow-undefined',
            '-Wl,-z,stack-size=2097152', '-Wl,--initial-memory=33554432', '-Wl,--strip-all',
            '-Wl,--wrap=sin,--wrap=cos', '-o', result], check=True)
    write('fused.bin', result.read_bytes())


def model(file, dst):
    import mujoco
    assert mujoco.__version__ == '3.6.0'
    scene = mujoco.MjModel.from_xml_path(str(file))
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder)/'scene.mjb'
        mujoco.mj_saveModel(scene, str(target), None)
        write(dst, target.read_bytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('wasi_sdk', type=Path)
    parser.add_argument('mujoco', type=Path)
    parser.add_argument('libccd', type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        build(args.wasi_sdk.resolve()/'bin/clang', args.mujoco, args.libccd, Path(tmp))
    model(OUT.parents[1]/'envpool/cheetah.xml.txt', 'cheetah.bin')
    model(OUT.parents[1]/'ant/scene.xml.txt', 'ant.bin')
