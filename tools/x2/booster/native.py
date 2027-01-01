"""Exercise the upstream Python evaluator with Clang-compiled Booster T2 kernels."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

import mujoco
import numpy as np
from portable import adapt, check_sources

CLIP = 'examples/squat_and_reach.npz'


def make(code, stage, timed):
    path = stage / "t2"
    path.mkdir()
    for name in ("controller.py", "estimator.c", "plan.c"):
        shutil.copyfile(code / 'controllers/t2' / name, path / name)
    lib = Path(mujoco.__file__).resolve().parent
    sha = hashlib.sha256(b"split")
    for stem in ("estimator", "plan"):
        file = path / (stem + ".c")
        sha.update(file.read_bytes())
        port = stage / file.name
        port.write_text(adapt(file.read_text(), stem, timed))
        subprocess.run(["clang", "-O3", "-mcpu=native" if sys.platform == "darwin" else "-march=native",
                        "-ffast-math", "-ffp-contract=on", "-fPIC", "-c", "-I", lib / "include", port],
                       cwd=stage, check=True)
    library, = [p for p in lib.glob("libmujoco.*") if ".so." in p.name or p.suffix == ".dylib"]
    subprocess.run(["clang", "-shared", "estimator.o", "plan.o", library, "-lm", "-Wl,-rpath," + str(lib),
                    "-o", path / f"{mujoco.__version__}.{sha.hexdigest()}.so"], cwd=stage, check=True)
    return path


def main():
    p = argparse.ArgumentParser()
    p.add_argument("code", type=Path)
    p.add_argument("out", type=Path)
    p.add_argument("--timed", action="store_true", help="allow both CPU timeouts and measured execution delay")
    p.add_argument("--seeds", type=int, default=3)
    p.add_argument("--modes", default="official,hardware,clean,official_delay,push,mismatch")
    args = p.parse_args()
    code = args.code.resolve()
    check_sources(code)
    assert mujoco.__version__ == "3.11.0"
    sys.path.insert(0, str(code))
    from cbwbt import evaluate, motion, plant
    args.out.mkdir(parents=True, exist_ok=True)
    rows = []
    m = plant.build()
    ref = motion.load(code / CLIP)
    assert evaluate.source_bytes(code / 'controllers/t2') == 89587
    with TemporaryDirectory() as stage:
        ctrl = evaluate.load_controller(make(code, Path(stage), args.timed))(plant.build())
        for mode in args.modes.split(","):
            for seed in range(args.seeds):
                row, log = evaluate.episode(ctrl, m, ref, CLIP, seed, mode, 50, args.timed, trace=True)
                row.update(stops=ctrl.stops)
                rows.append(row)
                q,v,u,t = map(np.asarray,zip(*log))
                np.savez(args.out / f"{mode}-{seed}.npz", q=q, v=v, u=u, t=t)
                print(mode,seed,row['steps'],row['done'],row['stops'],round(row['normalized_return'],6),
                      round(row['ms']['p50'],3), flush=True)
                (args.out / 'native.json').write_text(json.dumps(rows, default=float, allow_nan=False, indent=2))


if __name__ == "__main__":
    main()
