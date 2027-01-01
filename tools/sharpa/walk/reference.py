"""Re-run the reviewed upstream evaluator on a separate CPU environment."""
import argparse
import hashlib
import importlib.util
import json
import platform
import re
import sys
import tempfile
import time
from pathlib import Path

import mujoco
import numpy as np

HERE = Path(__file__).resolve().parent
REVISION = "9f28473aea67b2cacf35610435ca9c7add3c706b"
EXTRA_SHA = "3e849104f8b6bd7095e3a3fe4f981b2402489e7a85823ba490ff698e89a14ebe"
SOURCE = json.loads((HERE / "sources.json").read_bytes())
COLUMNS = "time qpos qvel ctrl com clearance force slip".split()
STATS = "mu x y dy first second clear steps reason ok flight slip".split()


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify(root):
    # Do not add a checkout to sys.path. Only ground.py, experiments/eval.py
    # and a policy matching the checked manifest are imported from there.
    for name, expected in SOURCE.items():
        path = (root / name).resolve()
        if not path.is_relative_to(root) or digest(path) != expected:
            raise ValueError(f"Expected {REVISION} at {name}")
    if digest(HERE / "extra.json") != EXTRA_SHA:
        raise ValueError("The frozen set of friction draws changed")


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def compact(row):
    return {k: row[k] for k in STATS}


def settings(root, suite):
    by_key = {}
    for line in (root / "experiments/runs/log.jsonl").read_bytes().splitlines():
        row = json.loads(line)
        match = re.fullmatch(r"(?:grid_)?([A-F][0-9])", row["id"])
        if not match:
            continue
        gait = match[1]
        mu = row["mu"]
        setting = str(round(100 * mu))
        key = gait + "_" + setting
        if key in by_key or int(setting) / 100 != mu:
            raise ValueError(key)
        by_key[key] = dict(key=key, gait=gait, setting=setting, mu=mu, author=compact(row))
    if len(by_key) != 329 or len({r["gait"] for r in by_key.values()}) != 37:
        raise ValueError("Incomplete author comparison")
    for i, mu in enumerate(json.loads((HERE / "extra.json").read_bytes()), 1):
        setting = f"new-{i}"
        key = "F3_" + setting
        by_key[key] = dict(key=key, gait="F3", setting=setting, mu=mu, author=None)
    smoke = "F3_100 B0_100 C0_100 A1_100 F3_81 F3_new-1".split()
    core = [r["key"] for r in by_key.values()
            if r["gait"] == "F3" or r["setting"] == "100"]
    keys = smoke
    if suite != "smoke":
        keys += core
    if suite == "all":
        keys += list(by_key)
    return [by_key[k] for k in dict.fromkeys(keys)]


def delta(a, b):
    n = min(len(a), len(b))
    return float(np.max(np.abs(a[:n].astype(np.float64) - b[:n])))


def analyze(path, archive, out, n):
    with np.load(path, allow_pickle=False) as run:
        # The first 80 scalars include every state field read by any policy.
        data = {name: run[name] for name in COLUMNS}
        joined = np.column_stack([data[k] for k in COLUMNS]).astype("<f8", copy=False)
        if joined.shape != (n+1, 94) or not np.isfinite(joined).all():
            raise ValueError(f"Incomplete trajectory at {out.name}")
        joined.tofile(out)
        other = {}
        for i, line in enumerate(run["support"]):
            d = json.loads(line)
            if len(d) > 5:
                other[i] = d
        report = dict(bytes=out.stat().st_size, sha256=digest(out), extra=other)
        if archive:
            with np.load(archive, allow_pickle=False) as saved:
                err = {name: delta(saved[name], data[name]) for name in COLUMNS}
                report["archive"] = dict(frames=len(saved["time"]), maxabs=err)
        return report


def save(path, obj):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")
    tmp.replace(path)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("checkout", type=Path)
    ap.add_argument("work", type=Path)
    ap.add_argument("--suite", choices=("smoke", "core", "all"), default="smoke")
    args = ap.parse_args()
    if (mujoco.__version__, np.__version__) != ("3.6.0", "1.26.4"):
        raise ValueError("Use mujoco==3.6.0 numpy==1.26.4")
    sys.dont_write_bytecode = True
    root, work = args.checkout.resolve(), args.work.resolve()
    if work.is_relative_to(root):
        raise ValueError("Keep the scratch folder outside the source tree")
    verify(root)
    work.mkdir(exist_ok=True, parents=True)
    items = settings(root, args.suite)
    env = dict(revision=REVISION, python=platform.python_version(),
               machine=platform.machine(), system=platform.system(),
               numpy=np.__version__, mujoco=mujoco.__version__)
    module("ground", root / "ground.py")
    ev = module("walk_eval", root / "experiments/eval.py")
    runroot = root / "experiments/runs"
    policies = {}
    start = time.monotonic()
    with tempfile.TemporaryDirectory(dir=work) as temp:
        ev.R = Path(temp)
        for i, item in enumerate(items, 1):
            key, gait = item["key"], item["gait"]
            output = work / (key + ".native.json")
            frames = work / (key + ".f64")
            if output.exists() and frames.exists():
                last = json.loads(output.read_bytes())
                if (last["env"] == env and last["meta"] == item
                        and digest(frames) == last["sha256"]):
                    continue
            src = root / "freeze/nominal/policy.py" if gait == "F3" else runroot / (gait + ".py")
            if gait not in policies:
                if digest(src) != SOURCE[str(src.relative_to(root))]:
                    raise ValueError(gait)
                policies[gait] = ev.load(src)
            row = ev.simulate(policies[gait], mu=item["mu"], file="trial.npz")
            name = "experiments/runs/" + key + ".npz"
            ref = root / name if name in SOURCE else None
            data = analyze(ev.R / "trial.npz", ref, frames, row["steps"] // 10)
            save(output, dict(env=env, meta=item, native=compact(row), **data))
            print(f"{i:3d}/{len(items)} {key:11s} {row['steps']:5d} "
                  f"{row['x']:+.6f} {row['y']:.6f} {row['reason'] or row['ok']!s:5} "
                  f"{time.monotonic()-start:.1f}s", flush=True)
    save(work / "plan.json", dict(env=env, suite=args.suite, items=items))


if __name__ == "__main__":
    main()
