"""Capture a reference run through the untouched board evaluator, Gymnasium and MuJoCo."""
import argparse
import json
import platform
import sys
from pathlib import Path

import gymnasium as gym
import mujoco
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from package import checked, ENTRY, TASK, FIRST

# One row per environment decision. The extra native world checks individual 20 ms ticks.
COLUMNS = ["x", "theta", "v", "omega", "raw", "action", "x1", "theta1", "v1", "omega1",
           "x2", "theta2", "v2", "omega2", "actuator", "force", "reward", "terminated", "truncated", "time"]
VERSIONS = ("1.4.0", "1.26.4", "3.3.0")


def capture(episode, path, seed):
    make = gym.make
    scope, load = episode.__globals__, episode.__globals__["load"]
    values = np.empty((1000, len(COLUMNS)), "<f8")
    index = 0

    def mounted(name):
        if name != "InvertedPendulum-v5":
            raise ValueError("Wrong task")
        env = make(name)
        reset, step = env.reset, env.step
        core = env.unwrapped
        m, d = core.model, core.data
        shadow = mujoco.MjData(m)
        assert core.frame_skip == 2 and m.opt.timestep == .02 and env.spec.max_episode_steps == 1000
        assert list(m.actuator_ctrlrange[0]) == [-3, 3] and m.actuator_gear[0, 0] == 100

        def begin(*args, **kwargs):
            obs, info = reset(*args, **kwargs)
            shadow.qpos[:] = d.qpos
            shadow.qvel[:] = d.qvel
            mujoco.mj_forward(m, shadow)
            return obs, info

        def after(a):
            nonlocal index
            # Score on the original env.step, with nstep=2, including its own post-constraint pass.
            obs, reward, term, trunc, info = step(a)
            row = values[index]
            row[5] = a.item()
            shadow.ctrl[:] = a
            mujoco.mj_step(m, shadow)
            row[6:8], row[8:10] = shadow.qpos, shadow.qvel
            mujoco.mj_step(m, shadow)
            if not (np.array_equal(d.qpos, shadow.qpos) and np.array_equal(d.qvel, shadow.qvel)
                    and np.array_equal(d.qacc_warmstart, shadow.qacc_warmstart)):
                raise RuntimeError(f"Split integration mismatch at {seed}, {index+1}")
            row[10:14] = obs
            row[14:] = d.actuator_force[0], d.qfrc_actuator[0], reward, term, trunc, d.time
            index += 1
            return obs, reward, term, trunc, info

        env.reset = begin
        env.step = after
        return env

    def instrument(filename):
        play = load(filename)

        def watched(o):
            raw = play(o)
            values[index, :4] = o
            values[index, 4] = raw
            return raw

        return watched

    gym.make = mounted
    scope["load"] = instrument
    try:
        result = episode((TASK, str(path), seed))
    finally:
        gym.make = make
        scope["load"] = load
    rows = values[:index]
    if not (result["steps"] == index and rows[:, 16].sum() == result["ret"]
            and np.array_equal(rows[1:, :4], rows[:-1, 10:14]) and np.isfinite(rows).all()
            and np.array_equal(rows[:, 5] * 100, rows[:, 15])):
        raise RuntimeError(f"Trace or actuator check failed on {seed}")
    return result, rows


def run(root, output, count):
    if (gym.__version__, np.__version__, mujoco.__version__) != VERSIONS or sys.version_info[:2] != (3, 12):
        raise RuntimeError("Use Python 3.12 and the package versions from requirements.txt")
    raw, meta = checked(root)
    if not 1 <= count <= 500:
        raise ValueError("Expected 1–500 starts")
    space = {"__name__": "common"}
    exec(compile(raw["common.py"], "common.py", "exec"), space)
    output.mkdir(parents=True, exist_ok=True)
    record = {"host": platform.system(), "python": platform.python_version(), "gymnasium": gym.__version__,
              "numpy": np.__version__, "mujoco": mujoco.__version__, "board": meta, "columns": COLUMNS,
              "episodes": []}
    for i in range(count):
        seed = FIRST + i
        result, rows = capture(space["episode"], root / ENTRY, seed)
        rows.tofile(output / f"{seed}.bin")
        record["episodes"].append(result)
        if (i+1) % 50 == 0 or i+1 == count:
            print(f"{i+1:3d}/{count}  {seed}  return {result['ret']:.0f}  x {rows[-1,10]:+.6g}  "
                  f"max angle {np.max(np.abs(rows[:,11])):.6g}  max action {np.max(np.abs(rows[:,5])):.6g}", flush=True)
    (output / "native.json").write_text(json.dumps(record, indent=2) + "\n")
    print(sum(r["success"] for r in record["episodes"]), "passes,",
          sum(r["steps"] for r in record["episodes"]), "decisions")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--count", type=int, default=500)
    a = p.parse_args()
    run(a.checkout.resolve(), a.output, a.count)
