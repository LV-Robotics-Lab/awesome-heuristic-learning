"""Extend the gallery's pinned MuJoCo 3.15 build in a private directory."""
import argparse
from pathlib import Path
import sys, shutil, inspect
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'mj315'))
import build

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    for key in ('wasi_sdk', 'mujoco', 'libccd'):
        p.add_argument(key,type=Path)
    p.add_argument('--out',type=Path,default=HERE.parents[1]/'docs/lab/inkpanda/mj')
    args = p.parse_args()
    out = args.out
    out.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        src = root / 'ink'
        src.mkdir()
        for f in ('friction.c', 'fused.c'):
            shutil.copyfile(build.HERE/f,src/f)
        (src/'world.c').write_text((build.HERE/'world.c').read_text()+(HERE/'ink.c').read_text())
        (root/'mj36').mkdir()
        shutil.copyfile(build.HERE.parent/'mj36/trig.c',root/'mj36/trig.c')
        build.HERE = src
        text=inspect.getsource(build.build).replace("50331648","134217728")
        exec(text,vars(build))
        build.build(args.wasi_sdk.resolve()/'bin/clang', args.mujoco.resolve(), args.libccd.resolve(),
                    root, lambda name,b:(out/name).write_bytes(b))
