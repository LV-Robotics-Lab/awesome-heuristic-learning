"""Independent observer around the original unmodified episode() and five byte-sized files."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import platform
import sys
import tempfile

import gymnasium as gym
import numpy as np

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1] / "docs/lab/classic-golf"
TASKS = ("cartpole", "acrobot", "mountaincar", "mountaincar-cont", "pendulum")


def checked(path):
    raw = (BASE / path).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if path == "release.json":
        if digest != "fc32367a8d07ce08205481d75c0daa93b382114d7d9c86ca3883340f0a5d17ec":
            raise ValueError("Unexpected release")
    elif [len(raw), digest] != json.loads(checked("release.json"))["files"][path]:
        raise ValueError(f"Unexpected {path}")
    return raw


def read(env):
    return [float(x) for x in env.unwrapped.state]


def observe(episode, path, task, seed):
    make = gym.make
    space = episode.__globals__
    load = space["load"]
    log = {"task": task, "trace": []}

    def instrument(name):
        env = make(name)
        reset, step = env.reset, env.step

        def start(*args, **kwargs):
            o, info = reset(*args, **kwargs)
            log["start"] = [o.tolist(), read(env)]
            return o, info

        def advance(a):
            o, r, term, trunc, info = step(a)
            log["trace"][-1].extend([float(np.asarray(a).item()), o.tolist(), read(env),
                                    float(r), bool(term), bool(trunc)])
            return o, r, term, trunc, info

        env.reset = start
        env.step = advance
        return env

    def observe_play(name):
        play = load(name)

        def policy(o):
            raw = play(o)
            log["trace"].append([float(raw)])
            return raw
        return policy

    gym.make = instrument
    space["load"] = observe_play
    try:
        log.update(episode((task, str(path), seed)))
    finally:
        gym.make, space["load"] = make, load
    return log


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path)
    p.add_argument("--first", type=int, default=300000)
    p.add_argument("--count", type=int, default=500)
    p.add_argument("--tasks", choices=TASKS, nargs="+", default=TASKS)
    p.add_argument("--reference", type=Path, help="Optional independently computed per-seed results")
    args = p.parse_args()
    if (gym.__version__, np.__version__) != ("1.4.0", "1.26.4"):
        raise RuntimeError("Use gymnasium==1.4.0 numpy==1.26.4")
    print(platform.python_version(), "Gymnasium", gym.__version__, "NumPy", np.__version__)
    space = {"__name__": "common"}
    exec(compile(checked("common.py.txt"), "common.py", "exec"), space)
    with tempfile.TemporaryDirectory() as tmp, gzip.open(args.output, "wt", compresslevel=1) as f:
        for task in args.tasks:
            ref = {}
            if args.reference:
                ref = {x["seed"]: x for x in json.loads(
                    (args.reference / f"{task}-300000-300500.json").read_bytes())}
            path = Path(tmp) / (task + ".py")
            path.write_bytes(checked(path.name + ".txt"))
            solved, steps, ret, failed = 0, 0, 0., []
            for seed in range(args.first, args.first + args.count):
                log = observe(space["episode"], path, task, seed)
                if ref and any(log[k] != v for k, v in ref[seed].items()):
                    raise ValueError((task, seed, ref[seed]))
                if log["steps"] != len(log["trace"]):
                    raise ValueError("Trace length")
                print(json.dumps(log, separators=(",", ":"), allow_nan=False), file=f)
                solved += log["success"]
                steps += log["steps"]
                ret += log["ret"]
                if not log["success"]:
                    failed.append(seed)
            print(task, solved, "/", args.count, steps, ret / args.count, failed, flush=True)


if __name__ == "__main__":
    main()
