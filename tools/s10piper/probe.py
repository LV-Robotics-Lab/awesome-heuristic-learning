"""Run from a clean checkout of heuristic-learning-s10piper. No hardware I/O."""
import argparse
import json
import platform
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
import mujoco as mj
import numpy as np
from train import rollout
from train.search import initial

parser = argparse.ArgumentParser()
parser.add_argument("dest", type=Path)
parser.add_argument("lessons", nargs="*")
parser.add_argument("--version", choices=["both", "selected", "initial"], default="both")
args = parser.parse_args()
args.dest.mkdir(exist_ok=True, parents=True)
(args.dest/"environment.json").write_text(json.dumps(dict(
    arch=platform.machine(), os=sys.platform, python=sys.version.split()[0],
    numpy=np.__version__, mujoco=mj.__version__)))
master = json.loads(Path("configs/policy.json").read_text())
seeds = initial()
f = None

class Instrumented(rollout.World):
    def step(self):
        super().step()
        c = self.climb
        if c and (c.hold is not None or c.locked) and not summary["guard"]:
            summary["guard"] = {"tick": self.k, "clock": c.k,
                                "pitch": float(np.degrees(c.pitch)),
                                "kind": "rate" if c.locked else "pitch"}
        if self.k % 4 == 0:
            f.flush()
        for a in (self.d.qpos, self.d.qvel, self.d.ctrl, self.gyro):
            f.write(a.tobytes())
        f.write(np.array([
            c.k if c else self.k, c.pitch if c else self.attitude.pitch,
            c.yaw if c else self.attitude.yaw, c.asym if c else 0,
            float(bool(c and c.hold is not None)), float(bool(c and c.locked))
        ], dtype="<f8").tobytes())

rollout.World = Instrumented
for lesson in args.lessons or ["ascent", "descent", "short"] + [e for e in rollout.LESSONS if e not in ("ascent","descent")]:
    title = "descent" if lesson == "short" else lesson
    spec = rollout.LESSONS[title]
    seconds = spec["seconds"]
    if lesson == "short":
        spec["seconds"] = 8
    for version, params in (("selected", master), ("initial", seeds)):
        if args.version not in ("both", version):
            continue
        dest = args.dest / (lesson + "-" + version)
        if dest.with_suffix(".json").exists():
            continue
        summary = {"guard": None, "seconds": spec["seconds"], "version": version}
        with dest.with_suffix(".f64").open("wb") as f:
            result = rollout.run(params, title)
        result["loss"] = rollout.loss(result)
        summary.update(result)
        dest.with_suffix(".json").write_text(json.dumps(summary, allow_nan=False) + "\n")
        print(lesson, version, result["x"], result["loss"], summary['guard'], flush=True)
    spec["seconds"] = seconds
