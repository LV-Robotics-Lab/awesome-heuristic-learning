"""Local, single-process comparison against the public Python policies and gym-pusht.

Examples from the gallery root
  python -IB tools/push-golf/native.py /verified/policy-golf /tmp/golf-ref --sample
  python -IB tools/push-golf/native.py /verified/policy-golf /tmp/golf-ref
"""
import argparse
import hashlib
import json
import os
import platform
import sys
import types
from importlib.metadata import version
from pathlib import Path
from time import monotonic

for name in ("OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OMP_NUM_THREADS",
             "MKL_NUM_THREADS", "NUMBA_NUM_THREADS", "OPENCV_FOR_THREADS_NUM"):
    os.environ[name] = "1"
os.environ.update(SDL_VIDEODRIVER="dummy", SDL_AUDIODRIVER="dummy", PYGAME_HIDE_SUPPORT_PROMPT="1")
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
GALLERY = ROOT / "docs/lab/push-golf"
PIN = "27be6f38f7f6bae18d95d5cf1020db3eb769c311"
FILES = {360: "tasks/pusht-pixels.py", 257: "tasks/pusht.py", 283: "tasks/extra/pusht_hold.py"}
SAMPLES = {
    (360, 300000): [300000, 300269, 300326, 300455, 300486],
    (257, 300000): [300000, 300269, 300499],
    (283, 100000): [100000, 100026, 100098, 100107, 100468],
    (283, 300000): [300000, 300105, 300297, 300476],
    (360, 100000): [100000, 100098, 100468],
    (257, 100000): [100000, 100098, 100468],
}

def digest(data):
    return hashlib.sha256(data).hexdigest()

def encode(x):
    return json.dumps(x, separators=(",", ":"), allow_nan=False)

def checked(root):
    rel = json.loads((GALLERY / "release.json").read_text())
    assert rel["pin"] == PIN
    files = {}
    for path, (length, sha) in rel["files"].items():
        p = root / path
        b = p.read_bytes()
        if p.is_symlink() or len(b) != length or digest(b) != sha:
            raise ValueError(f"Source mismatch in {path}. Use {PIN} and preserve all line endings.")
        files[path] = b
        if path.endswith(".py"):
            name = path.removeprefix("tasks/").replace("/", "-") + ".txt"
            if (GALLERY / name).read_bytes() != b:
                raise ValueError(f"Packaged source differs from {path}")
    for n, file in FILES.items():
        assert len(files[file]) == n
    verified = json.loads(files["results/verified.json"])
    hold = next(x for x in json.loads(files["results/agents/pusht_min.json"]) if x["file"] == "pusht_hold.py")
    assert hold["test"]["seeds"] == "100000-100499"
    evidence = {}
    for n, key in ((360, "pusht-pixels"), (257, "pusht")):
        q = verified[key]
        assert q["bytes"] == n and q["file"] == FILES[n] and q["n"] == 500
        evidence[f"{n}-300000"] = {k:q[k] for k in ("success", "mean_steps", "failed")}
    t = hold["test"]
    evidence["283-100000"] = dict(success=t["covered_at_step_300"], ever=t["covered_at_any_step"],
        failed=t["not_held_seeds"], mean_steps=300, historical_size=hold["bytes"])
    rgb = json.loads(files["results/agents/pusht_pixels.json"])[0]
    state = json.loads(files["results/agents/pusht_min.json"])[0]
    assert rgb["test_seeds"] == state["test"]["seeds"] == "100000-100499"
    historical = {
        "360-100000":dict(file=rgb["file"],bytes=rgb["bytes"],success=rgb["test_success"]),
        "257-100000":dict(file=state["file"],bytes=state["bytes"],success=state["test"]["success"]),
    }
    return files, evidence, historical

def module(files, path):
    result = types.ModuleType(Path(path).stem)
    result.__file__ = path
    exec(compile(files[path], path, "exec"), result.__dict__)
    return result

def keep_playing(env, play, seed, np):
    # The upstream hold_runner.py is not in the release. This is the documented
    # state-observation held test, with the standard action clip at every tick.
    try:
        o, _ = env.reset(seed=seed)
        for t in range(300):
            o, r, term, trunc, info = env.step(np.clip(np.asarray(play(o), np.float32), 0, 512))
        return dict(seed=seed, success=bool(term), steps=t + 1)
    finally:
        env.close()

def run(common, gym, play, n, seed, np):
    make = gym.make
    obs_type = "pixels_agent_pos" if n == 360 else "state"
    traces, inputs, commands = [], [], []
    outcomes = []
    def instrument(*args, **kwargs):
        assert kwargs["obs_type"] == obs_type
        env = make(*args, **kwargs)
        base = env.unwrapped
        reset, step = env.reset, env.step
        def observation(o):
            if n == 360:
                inputs.append([*o["agent_pos"].tolist(), digest(o["pixels"].tobytes())])
            else:
                inputs.append(o.tolist())
            traces.append([*base.agent.position, *base.agent.velocity, *base.block.position, base.block.angle,
                           *base.block.velocity, base.block.angular_velocity, base.n_contact_points])
        def start(*a, **kw):
            packet = reset(*a, **kw)
            observation(packet[0])
            return packet
        def issued(action):
            assert action.shape == (2,) and action.dtype == np.float32
            commands.append(action.tolist())
            packet = step(action)
            o, r, term, trunc, info = packet
            observation(o)
            outcomes.append([float(info["coverage"]), float(r), bool(term), bool(trunc)])
            return packet
        env.reset = start
        env.step = issued
        return env
    gym.make = instrument
    try:
        if n == 283:
            env = gym.make("gym_pusht/PushT-v0", obs_type=obs_type)
            result = keep_playing(env, play, seed, np)
        else:
            # Only the trusted in-memory loader and the observation recording
            # hooks above differ from the traditional command-line invocation.
            common.load = lambda path: play
            result = common.episode(("pusht-pixels" if n == 360 else "pusht", FILES[n], seed))
    finally:
        gym.make = make
    assert len(commands) == len(outcomes) == result["steps"] == len(inputs) - 1 == len(traces) - 1
    assert (n == 283 and len(commands) == 300) or not any(o[2] for o in outcomes[:-1])
    first = next((k+1 for k, o in enumerate(outcomes) if o[2]), 0)
    return dict(n=n, **result, first=first, observations=inputs, actions=commands, states=traces,
                outcomes=outcomes)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sample", action="store_true", help="Run 23 illustrative starts")
    parser.add_argument("--group", choices=[f"{n}-{start}" for n,start in SAMPLES])
    args = parser.parse_args()
    folder = args.output.resolve()
    if folder.is_relative_to(ROOT/"docs") or folder.is_relative_to(args.checkout.resolve()):
        raise ValueError("Keep private numerical comparisons outside both the site and the checkout")
    folder.mkdir(parents=True, exist_ok=True)
    files, published, historical = checked(args.checkout)
    common = module(files, "common.py")
    import numpy as np
    import gymnasium as gym
    import gym_pusht  # noqa: F401
    import cv2
    cv2.setNumThreads(1)
    versions = {k: version(k) for k in ("gymnasium", "gym-pusht", "numpy", "pymunk", "pygame", "opencv-python", "shapely")}
    assert versions["gym-pusht"] == "0.1.8" and versions["pymunk"] == "6.11.1"
    meta = dict(pin=PIN, python=platform.python_version(), machine=platform.machine(), versions=versions,
                published=published, earlierAgentLogs=historical, sample=args.sample)
    (folder/"reference.json").write_text(json.dumps(meta, indent=2)+"\n")
    print(encode(meta), flush=True)
    start_time = monotonic()
    for (n, start), tests in SAMPLES.items():
        label = f"{n}-{start}"
        if args.group and label != args.group:
            continue
        seeds = tests if args.sample else range(start, start + 500)
        play = module(files, FILES[n]).play
        failed, missed, total = [], [], 0
        dest = folder / (label+".jsonl")
        with dest.with_suffix(".part").open("w") as f:
            for i, seed in enumerate(seeds):
                r = run(common, gym, play, n, seed, np)
                f.write(encode(r)+"\n")
                if not r["success"]: failed.append(seed)
                if not r["first"]: missed.append(seed)
                total += r["steps"]
                if (i+1)%100 == 0 or i+1 == len(seeds):
                    print(label, i+1, "trials", total, "steps", "missed", missed, "failed", failed,
                          round(monotonic()-start_time, 2), "s", flush=True)
        dest.with_suffix(".part").replace(dest)

if __name__ == "__main__":
    main()
