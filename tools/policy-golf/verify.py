"""Run the pinned Policy Golf programs with upstream environments and success tests.

Use an isolated environment with Python 3.12 and the versions in requirements.txt.
    python -I verify.py /path/to/policy-golf --out /tmp/golf
    python -I verify.py /path/to/policy-golf --task pusht-pixels --out /tmp/golf
One worker. A fresh process per task (per 100 trials for robosuite).
"""
import argparse
from hashlib import sha256
from importlib.metadata import version
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
from time import monotonic
from types import ModuleType

PIN = "27be6f38f7f6bae18d95d5cf1020db3eb769c311"
HERE = Path(__file__).resolve().parent
for name in ("OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OMP_NUM_THREADS",
             "MKL_NUM_THREADS", "NUMBA_NUM_THREADS", "OPENCV_FOR_THREADS_NUM"):
    os.environ[name] = "1"
os.environ.update(SDL_VIDEODRIVER="dummy", SDL_AUDIODRIVER="dummy", PYGAME_HIDE_SUPPORT_PROMPT="1")


def checked(root):
    files = {}
    for name, digest in json.loads((HERE / "sha256.json").read_text()).items():
        data = (root / name).read_bytes()
        if sha256(data).hexdigest() != digest:
            raise ValueError(f"Check out {PIN} with unmodified line endings. Mismatch in {name}")
        files[name] = data
    return files


def hold(play, seed):
    import gymnasium as gym
    import gym_pusht  # noqa: F401
    import numpy as np
    env = gym.make("gym_pusht/PushT-v0", obs_type="state")
    try:
        obs, _ = env.reset(seed=seed)
        first = 0
        for i in range(300):
            obs, _, reached, _, info = env.step(np.clip(np.asarray(play(obs), np.float32), 0, 512))
            if reached and not first:
                first = i + 1
        # Continue through all 300 steps, even after early coverage.
        return dict(seed=seed, success=bool(reached), steps=i + 1,
                    first=first, final=float(info["coverage"]))
    finally:
        env.close()


def run_range(args, files, index):
    common = ModuleType("common")
    exec(compile(files["common.py"], str(args.checkout / "common.py"), "exec"), common.__dict__)
    path = args.checkout / index[args.task]["file"]
    result = []
    for seed in range(args.start, args.stop):
        if args.task == "pusht-hold":
            r = hold(common.load(path), seed)
        else:
            r = common.episode((args.task, str(path), seed))
        result.append(r)
    target = args.out / f"{args.task}-{args.start}-{args.stop}.json"
    target.write_text(json.dumps(result, allow_nan=False) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--task")
    parser.add_argument("--count", default=500, type=int, choices=range(1, 501), metavar="N")
    parser.add_argument("--start", type=int, help=argparse.SUPPRESS)
    parser.add_argument("--stop", type=int, help=argparse.SUPPRESS)
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    files = checked(args.checkout)
    index = json.loads(files["results/verified.json"])
    index["pusht-hold"] = dict(file="tasks/extra/pusht_hold.py", bytes=283, success=496)
    if args.start is not None:
        return run_range(args, files, index)
    manifest = dict(pin=PIN, python=platform.python_version(), platform=platform.platform(),
                    versions={pkg: version(pkg) for pkg in (
                        "numpy", "gymnasium", "gym-pusht", "pymunk", "pygame", "shapely",
                        "opencv-python", "mujoco", "gymnasium-robotics", "metaworld", "robosuite")})
    meta = args.out / "versions.json"
    if args.resume and meta.exists() and json.loads(meta.read_text()) != manifest:
        raise RuntimeError("Environment changed. Use a fresh output directory.")
    meta.write_text(json.dumps(manifest, indent=2) + "\n")
    selected = [args.task] if args.task else sorted(index, key=lambda name: (
        not name.startswith("pusht"), name.startswith("rs-"), name.startswith("mw-")))
    summary = {}
    failures = []
    for task in selected:
        start = monotonic()
        item = index[task]
        assert item["bytes"] == len(files[item["file"]])
        result = []
        batch = 100 if task.startswith("rs-") else 500
        for a in range(300000, 300000 + args.count, batch):
            b = min(a + batch, 300000 + args.count)
            target = args.out / f"{task}-{a}-{b}.json"
            if not (args.resume and target.exists()):
                child = subprocess.run([sys.executable, "-I", str(HERE / "verify.py"), str(args.checkout),
                                        "--task", task, "--out", str(args.out), "--start", str(a), "--stop", str(b)])
                if child.returncode:
                    failures.append(task)
                    print(task, "error", child.returncode, flush=True)
                    break
            result.extend(json.loads(target.read_text()))
        if task in failures:
            continue
        assert [r["seed"] for r in result] == list(range(300000, 300000 + args.count))
        ok = sum(int(r["success"]) for r in result)
        missed = [r["seed"] for r in result if not r["success"]]
        row = dict(bytes=item["bytes"], trials=len(result), passed=ok, reported500=item["success"],
                   meanSteps=sum(r["steps"] for r in result) / len(result), failures=missed)
        if "first" in result[0]:
            row["ever"] = sum(r["first"] > 0 for r in result)
        if "any_step" in result[0]:
            row["ever"] = sum(r["any_step"] for r in result)
        if "ret" in result[0]:
            row["meanReturn"] = sum(r["ret"] for r in result) / len(result)
        if args.count == 500 and "failed" in item:
            row["reportedFailuresMatch"] = item["failed"] == missed[:40]
            row["reportedMeanStepsMatch"] = abs(item["mean_steps"] - row["meanSteps"]) < 1e-8
        print(task, ok, len(result), item["success"], missed[:4], f"{monotonic()-start:.1f}s", flush=True)
        summary[task] = row
        (args.out / (f"{args.task}.json" if args.task else "summary.json")).write_text(
            json.dumps(summary, indent=2, allow_nan=False) + "\n")
    if failures:
        raise SystemExit(f"Failed to run {failures}")


if __name__ == "__main__":
    main()
