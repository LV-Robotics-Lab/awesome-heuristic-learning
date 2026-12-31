"""Small independent reference run with gym-pusht 0.1.8 and Chorispora's evaluator.

Pass a checkout of the pinned public repository. This script reads only the
five named files, verifies the hashes, then executes the original two modules
in memory. The optional detailed comparison file belongs outside the site.
"""
import argparse
import csv
import hashlib
import json
import os
import platform
import random
import sys
import types
from importlib.metadata import version
from pathlib import Path

for name in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS",
             "VECLIB_MAXIMUM_THREADS", "OPENCV_FOR_THREADS_NUM"):
    os.environ[name] = "1"
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")

PIN = "9b5017e0ac0fa9cf8ccd01a7db40249783275dad"
FILES = {
    "policy.py": "e82c90c72d401e85890fcc26bee61ed7cefdc2953204225ad6da650b81a1efb5",
    "evaluate.py": "cf697da60e5c40fb48ca36a9803785bca11186a457eb7c643255b83ce3aca73e",
    "results/plan.json": "69baee1c10b0ba20cb559982d77e6d77caea5d4c9a655b3301c46fbabdd084f1",
    "results/public.csv": "168aa8e7fcf22365e21df7ba051737222f8804854220c2fc15a594c355e94731",
    "results/fresh.csv": "9e3a9c1ecee3f29395d6f1accb63e5b8505246a39741fbce665189d3fb838ce9",
}
# Each published split's first, last, shortest, longest and nearest-threshold
# trial, plus the author's second example and an existing gallery timeout.
SEEDS = [1000, 1001, 1144, 1179, 1226, 1239, 1499, 1134607354,
         1746676748, 83292262, 707123806, 469200616]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verified(root):
    files = {name: (root / name).read_bytes() for name in FILES}
    for name, data in files.items():
        if digest(data) != FILES[name]:
            raise ValueError(f"Expected {name} at {PIN}")
    plan = json.loads(files["results/plan.json"])
    assert len(files["policy.py"]) == 2032
    assert plan["hash"] == {key: FILES[key] for key in ("policy.py", "evaluate.py")}
    seeds = {"public": list(range(*plan["public"])),
             "fresh": random.Random(plan["random_key"]).sample(range(2**20, 2**31), plan["random_n"])}
    lookup, totals = {}, {}
    for name, group in seeds.items():
        rows = list(csv.DictReader(files[f"results/{name}.csv"].decode().splitlines()))
        assert [int(row["seed"]) for row in rows] == group
        assert all(int(row["success"]) == (float(row["final_coverage"]) > .95) for row in rows)
        totals[name] = {"rows": len(rows), "success": sum(int(r["success"]) for r in rows),
                        "commands": sum(int(r["steps"]) for r in rows)}
        lookup.update({int(row["seed"]): row | {"split": name} for row in rows})
    assert len(lookup) == 5500
    return files, plan, lookup, totals


def native_module(name, root, files):
    module = types.ModuleType(name)
    filename = name + ".py"
    module.__file__ = str(root / filename)
    sys.modules[name] = module
    exec(compile(files[filename], module.__file__, "exec"), module.__dict__)
    return module


def record(ev, seed, row):
    # The policy receives exactly the observation supplied by the stock
    # evaluator. Its optional record list contains the input image for each
    # command and the final frame. Capture the outcomes after physics.
    env = ev.env
    calls = []
    step = env.step

    def observed(action):
        packet = step(action)
        _, reward, terminated, truncated, info = packet
        calls.append([float(info["coverage"]), float(reward), bool(terminated), bool(truncated)])
        return packet

    frames = []
    env.step = observed
    try:
        result = ev.episode(seed, record=frames)
    finally:
        env.step = step
    assert len(calls) == result["steps"] == len(frames) - 1
    actions = [action.tolist() for _, action in frames[:-1]]
    camera = [digest(im.tobytes()) for im, _ in frames]
    expected = None if not row else dict(
        split=row["split"], steps=int(row["steps"]), success=int(row["success"]),
        final_coverage=float(row["final_coverage"]))
    return dict(result=result, expected=expected, actions=actions, images=camera, outcomes=calls)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("release", type=Path)
    ap.add_argument("output", type=Path)
    ap.add_argument("--seeds", type=int, nargs="+", default=SEEDS)
    a = ap.parse_args()
    if a.output.resolve().is_relative_to(Path(__file__).resolve().parents[2] / "docs"):
        raise ValueError("Reference output belongs outside docs")
    files, plan, lookup, totals = verified(a.release)
    versions = {k: version(k) for k in plan["packages"]}
    if versions != plan["packages"]:
        raise RuntimeError(f"Install requirements.txt, found {versions}")
    native_module("policy", a.release, files)
    ev = native_module("evaluate", a.release, files)
    ev.setup()
    try:
        assert ev.env.unwrapped.obs_type == "pixels"
        report = dict(pin=PIN, python=platform.python_version(), machine=platform.machine(),
                      packages=versions, published=totals, episodes=[])
        for seed in a.seeds:
            case = record(ev, seed, lookup.get(seed))
            report["episodes"].append(case)
            print(seed, case["result"]["steps"], case["result"]["success"], flush=True)
        a.output.write_text(json.dumps(report, separators=(",", ":")) + "\n")
    finally:
        ev.env.close()


if __name__ == "__main__":
    main()
