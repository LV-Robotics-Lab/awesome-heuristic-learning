"""Run the posted function in the pinned G1 scene. No trajectories enter the site."""
import argparse
import csv
import hashlib
import math
from collections import Counter
from pathlib import Path

import mujoco as mj
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
HERE = ROOT / "docs/lab/g1-996"
POLICY = "eac98bf4b60d2ae317408c0a74f0c31236a288e572d612da74c9f69a274b2464"
MJB = "9568274a10e97cf46c49005803bb58ea7a15dbf87b3c6139408e47cb8163f97c"


def setup(root):
    assert mj.__version__ == "3.15.0"
    raw = (HERE / "policy.py.txt").read_bytes()
    assert len(raw) == 996 and hashlib.sha256(raw).hexdigest() == POLICY
    env = {}
    exec(compile(raw, "policy.py", "exec"), env)
    model = mj.MjModel.from_xml_path(str(root / "g1_scene.xml"))
    buf = np.empty(mj.mj_sizeModel(model), "u1")
    mj.mj_saveModel(model, None, buf)
    assert hashlib.sha256(buf).hexdigest() == MJB
    feet = model.geom_priority == 1
    assert feet.sum() == 8 and model.body("pelvis").id == 1
    model.geom_friction[feet, 0] = .8
    return model, mj.MjData(model), env["f"]


def observe(d):
    w, x, y, z = map(float, d.qpos[3:7])
    return (math.atan2(2*(w*x+y*z), 1-2*(x*x+y*y)),
            math.asin(max(-1., min(1., 2*(w*y-x*z)))),
            math.atan2(2*(w*z+x*y), 1-2*(y*y+z*z)), *map(float, d.qvel[3:6]))


def trial(model, d, f, force, degrees, offset, log=None):
    mj.mj_resetData(model, d)
    d.qpos[2] = .75
    d.qpos[7:] = f(0., 0., 0., 0., 0., 0., 0., 0., 0., 0.)
    mj.mj_forward(model, d)
    start = 1500 + round(offset * 500 * math.tau / 9.4 / 8)
    phi = math.radians(degrees)
    impulse = (force * math.cos(phi), force * math.sin(phi))
    min_z, vx, vy, ref = .75, None, None, None
    for step in range(3500):
        if step == 2500:
            ref = d.qpos[:2].copy()
        args = (d.time, .3 if step >= 250 else 0., 0., 0., *observe(d))
        ctrl = f(*args)
        d.ctrl[:] = ctrl
        d.xfrc_applied[1, :2] = impulse if start <= step < start + 50 else (0., 0.)
        mj.mj_step(model, d)
        if log is not None:
            log.write(np.asarray([*args, *ctrl, *d.qpos], dtype="<f8").tobytes())
        min_z = min(min_z, float(d.qpos[2]))
        if min_z < .45:
            break
    complete = min_z >= .45
    if complete:
        vx, vy = map(float, (d.qpos[:2] - ref) / 2)
    ok = complete and .20 <= vx <= .40 and abs(vy) <= .15
    return dict(force_N=force, degrees=degrees, phase=offset, onset_tick=start,
                ticks=step+1, status="recovered" if ok else "drift" if complete else "fell",
                x=round(float(d.qpos[0]), 6), y=round(float(d.qpos[1]), 6),
                min_z=round(min_z, 6), vx="" if vx is None else round(vx, 6),
                vy="" if vy is None else round(vy, 6))


def cases():
    yield 0, 90, 0
    for force in (30, 40, 60):
        for degrees in range(0, 360, 30):
            for offset in range(8):
                yield force, degrees, offset


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--traces", action="store_true")
    args = parser.parse_args()
    sim = setup(args.root)
    args.output.mkdir(exist_ok=True, parents=True)
    counts = Counter()
    with (args.output / "trials.csv").open("w") as fp:
        for i, case in enumerate(cases()):
            if args.traces:
                with (args.output / f"{i}.bin").open("wb") as log:
                    result = trial(*sim, *case, log)
            else:
                result = trial(*sim, *case)
            if i == 0:
                out = csv.DictWriter(fp, list(result), lineterminator="\n")
                out.writeheader()
            out.writerow(result)
            counts[(case[0], result["status"])] += 1
            if i % 24 == 0:
                fp.flush()
                print(i, dict(counts), flush=True)
