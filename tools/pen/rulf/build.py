"""Build the shared hand solver with the native MuJoCo snapshot API exposed."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
import importlib.util
import gzip
import shutil


HERE = Path(__file__).resolve().parent
TOOLS = HERE.parents[1]
OUTPUT = TOOLS.parent/'docs/lab/pen/rulf/engine'


def generate(cc, mj, ccd, save, source=TOOLS):
    common = source/'mj315'
    spec = importlib.util.spec_from_file_location('builder', common/'build.py')
    common_build = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(common_build)
    with TemporaryDirectory() as tmp:
        src = Path(tmp)/'mj315'
        src.mkdir()
        (src.parent/'mj36').mkdir()
        for name in ['world.c', 'fused.c', 'friction.c']:
            shutil.copyfile(common/name, src/name)
        shutil.copyfile(source/'mj36/trig.c', src.parent/'mj36/trig.c')
        with (src/'world.c').open('ab') as f:
            f.write(b'\n'+(HERE/'state.inc').read_bytes())
        common_build.HERE = src
        common_build.build(cc, mj, ccd, src.parent, save)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('wasi_sdk', type=Path)
    parser.add_argument('mujoco', type=Path)
    parser.add_argument('libccd', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    def save(name, data):
        path = OUTPUT/name
        if args.write:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        else:
            expected = path.read_bytes()
            if name.endswith('.bin'):
                expected, data = gzip.decompress(expected), gzip.decompress(data)
            if expected != data:
                raise ValueError('Unexpected engine file '+name)
    generate(args.wasi_sdk.resolve()/'bin/clang', args.mujoco, args.libccd, save)


if __name__ == '__main__':
    main()
