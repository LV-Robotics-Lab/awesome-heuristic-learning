"""Policy Golf MT1. Exact environment, untouched policies, a fresh MT1 for each seed.

Keep --out outside docs. Only reset state is used by pack.py. The per-step
references remain private to compare.mjs and are never read by the live demo.
"""
import argparse
import gzip
from hashlib import sha256
from importlib.metadata import version
import json
import os
from pathlib import Path
import sys
from time import monotonic
import warnings

for key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS",
            "VECLIB_MAXIMUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[key] = "1"

import gymnasium as gym
import metaworld
import numpy as np

PIN = "27be6f38f7f6bae18d95d5cf1020db3eb769c311"
VERSIONS = {"numpy": "1.26.4", "gymnasium": "1.4.0",
            "mujoco": "3.3.0", "metaworld": "3.1.2", "scipy": "1.17.1"}
PINS = Path(__file__).resolve().parents[1] / "policy-golf" / "sha256.json"
BODY = {"mw-door-open": "door", "mw-peg-insert-side": "box",
        "mw-window-open": "window", "mw-window-close": "window",
        "mw-drawer-open": "drawer", "mw-drawer-close": "drawer",
        "mw-button-press-topdown": "box"}
LIMITS = {"mw-reach": .05, "mw-push": .05, "mw-pick-place": .07,
          "mw-button-press-topdown": .024, "mw-peg-insert-side": .07,
          "mw-window-open": .05, "mw-window-close": .05,
          "mw-drawer-open": .03, "mw-drawer-close": .05 + .015,
          "mw-door-open": .08}


def read(root, pins):
    hashes = json.loads(pins.read_text())
    def checked(path):
        data = (root / path).read_bytes()
        if sha256(data).hexdigest() != hashes[path]:
            raise ValueError(f"{path}: check out {PIN} with original line endings")
        return data
    checked("common.py")
    index = json.loads(checked("results/verified.json"))
    assert set(LIMITS) == {k for k in index if k.startswith("mw-")}
    return {k: checked(index[k]["file"]) for k in LIMITS}, index, checked("LICENSE")


def snapshot(task, env, obs):
    m, d = env.model, env.data
    box = env.sawyer_observation_space
    assert env.reward_function_version == "v2" and env.frame_skip == 5
    assert env.action_scale == .01 and m.opt.timestep == .0025 and env.max_path_length == 500
    assert m.na == 0 and m.nu == 2 and m.nmocap == 1 and not d.xfrc_applied.any()
    assert not d.qfrc_applied.any() and not d.userdata.any()
    assert np.array_equal(obs[:18], obs[18:36]) and not obs[11:18].any()
    assert np.array_equal(obs[36:], env._target_pos)
    assert obs.dtype == np.float64 and obs.shape == (39,)
    assert np.array_equal(box.low[:18], box.low[18:36])
    assert np.array_equal(box.high[:18], box.high[18:36])
    assert np.isneginf(box.low[4:18]).all() and np.isposinf(box.high[4:18]).all()
    assert np.array_equal(d.mocap_quat.ravel(), [1, 0, 1, 0])
    fields = [obs[:11], env._target_pos, d.qpos, d.qvel, d.qacc_warmstart, d.ctrl,
              d.mocap_pos.ravel(), d.mocap_quat.ravel()]
    if task in BODY:
        fields.append(m.body(BODY[task]).pos)
    if task != "mw-button-press-topdown":
        fields.append(m.site("goal").pos)
    if task == "mw-drawer-close":
        assert env.TARGET_RADIUS + .015 == LIMITS[task]
    cfg = {k: getattr(m, k) for k in ("nq", "nv", "ngeom", "nsite", "nbody", "nmesh")}
    cfg.update(xml="sawyer_xyz/" + Path(env.model_name).name, time=d.time,
               weld=m.eq_data.ravel().tolist(), body=BODY.get(task), limit=LIMITS[task],
               lo=env.mocap_low.tolist(), hi=env.mocap_high.tolist(),
               lower=np.r_[box.low[:4], box.low[36:]].tolist(),
               upper=np.r_[box.high[:4], box.high[36:]].tolist())
    return cfg, np.concatenate(fields).tolist()


def distance(task, env, o):
    v = o[4:7] - env._target_pos
    if task == "mw-reach":
        v = env.tcp_center - env._target_pos
    elif task == "mw-peg-insert-side":
        v = (env.data.site("pegHead").xpos - env._target_pos) * [1, 2, 2]
    elif task in ("mw-window-open", "mw-window-close", "mw-door-open"):
        return abs(v[0])
    elif task == "mw-button-press-topdown":
        return abs(v[2])
    return np.linalg.norm(v)


def trial(task, program, seed):
    scope = {}
    exec(compile(program, f"{task}.py", "exec"), scope)
    play = scope["play"]
    env = gym.make("Meta-World/MT1", env_name=task[3:] + "-v3", seed=seed)
    try:
        obs, _ = env.reset(seed=seed)
        live = env.unwrapped
        cfg, reset = snapshot(task, live, obs)
        # Each diagnostic row stores pre-step observation, raw and clipped
        # action, post-step error and generalized coordinates.
        refs = np.empty((500, 48 + cfg["nq"]), dtype="<f8")
        for t in range(500):
            row = refs[t]
            row[:39] = obs
            raw = play(obs)
            action = np.clip(np.asarray(raw, np.float32), -1, 1)
            row[39:43] = raw
            row[43:47] = action
            obs, _, term, trunc, info = env.step(action)
            row[47] = distance(task, live, obs)
            row[48:] = live.data.qpos
            success = bool(info["success"] >= 1)
            assert success == (row[47] <= cfg["limit"]), (task, seed, t, row[47], info)
            if success or term or trunc:
                break
        rows = refs[:t+1]
        assert np.isfinite(rows).all() and np.isfinite(obs).all()
        data = rows.tobytes() + np.asarray(obs, dtype="<f8").tobytes()
        result = dict(seed=seed, success=success, steps=t+1)
        return cfg, dict(result=result, reset=reset, sha=sha256(data).hexdigest()), data
    finally:
        env.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("--pins", type=Path, default=PINS)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--task", choices=list(LIMITS))
    parser.add_argument("--count", type=int, default=500)
    parser.add_argument("--compare", type=Path, help="Optional raw output directory of tools/policy-golf/verify.py")
    args = parser.parse_args()
    assert 0 < args.count <= 500 and sys.version_info[:2] == (3, 12)
    for mod, v in VERSIONS.items():
        assert version(mod) == v, (mod, version(mod), v)
    programs, _, _ = read(args.checkout, args.pins)
    # Passive checker's reset-space notices also occur upstream. MT1 returns
    # an unclipped observation on reset, and applies observation bounds on step.
    warnings.filterwarnings("ignore", category=UserWarning, module="gymnasium.utils.passive_env_checker")
    start = monotonic()
    for task, program in programs.items():
        if args.task and args.task != task:
            continue
        output = args.out / task
        output.mkdir(parents=True, exist_ok=True)
        raw = args.compare / f"{task}-300000-300500.json" if args.compare else None
        expected = json.loads(raw.read_text()) if raw else None
        config = output / "config.json"
        for i in range(args.count):
            seed = 300000 + i
            meta = output / f"{seed}.json"
            target = output / f"{seed}.gz"
            if meta.is_file() and target.is_file() and config.is_file():
                record = json.loads(meta.read_text())
                assert record["sha"] == sha256(gzip.decompress(target.read_bytes())).hexdigest()
            else:
                cfg, record, data = trial(task, program, seed)
                if config.exists():
                    assert cfg == json.loads(config.read_text())
                else:
                    config.write_text(json.dumps(cfg, indent=2, allow_nan=False) + "\n")
                target.write_bytes(gzip.compress(data, compresslevel=1, mtime=0))
                meta.write_text(json.dumps(record, allow_nan=False) + "\n")
            assert record["result"]["seed"] == seed
            if expected:
                assert record["result"] == expected[i], (record["result"], expected[i])
            if i % 50 == 49 or i + 1 == args.count:
                print(task, i+1, "elapsed", round(monotonic()-start, 1), "s", flush=True)


if __name__ == "__main__":
    main()
