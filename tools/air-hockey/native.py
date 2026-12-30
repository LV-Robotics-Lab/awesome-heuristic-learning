"""Capture original dev rollouts in memory. Requires a local copy of the release."""

from __future__ import annotations

import argparse
from hashlib import sha256
import gzip
import json
from pathlib import Path
import platform
import sys

WEB = Path(__file__).resolve().parents[2] / "docs/lab/air-hockey"
MODELS = ("improved", "initial", "random")
ENV = "AirHockeyArm-v0"


def verify_sources(directory):
    meta = json.loads((WEB / "upstream.js").read_text().split("export const upstream=")[1].rstrip(";\n"))
    for key, digest in meta["files"].items():
        if sha256((directory / key).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Different upstream source at {key}. Use {meta['commit']}.")
    return meta["commit"]


def observe(env, policy, seed, ref):
    # Capture values from the real functions without altering a simulator step.
    from hl_benchmark.air_hockey_env import inverse_kinematics
    origin = env.step.__code__
    decision = policy.act.__code__
    ik = inverse_kinematics.__code__
    data = {}
    marks = {
        155: "lead", 222: "near", 229: "lined", 236: "around", 247: "track",
        253: "side", 259: "back",
    }

    def select(frame, event, arg):
        if event != "call":
            return
        code = frame.f_code
        if code not in (decision, origin, ik):
            return

        def watch(active, kind, result):
            if kind == "line" and code is decision:
                n = active.f_lineno
                if n in marks:
                    data["tests"].append(marks[n])
            if kind == "return":
                f = active.f_locals
                if code is decision and "pred_px" in f:
                    data["lead"] = [f[k] for k in (
                        "pred_px", "pred_py", "aim_y", "approach_quality", "offset",
                        "ideal_mx", "ideal_my", "target_x", "target_y", "lookahead",
                    )]
                elif code is ik:
                    data["ik"] = list(result)
                elif code is origin:
                    data["target"] = [f["target_x"], f["target_y"], f["strike"]]
                    data["mallet"] = [f["mx"], f["my"], f["mvx"], f["mvy"]]
                    data["contact"] = [f["dist"], f.get("rel_v"), f.get("strike_power")]
                    data["wall"] = bool(f["wall_hit"])
            return watch

        return watch

    env.action_space.seed(seed)
    policy.reset(seed)
    obs, _ = env.reset(seed=seed)
    initial = obs.tolist()
    frames = []
    total = 0.0
    sys.settrace(select)
    try:
        while True:
            data = {"tests": []}
            action = policy.act(obs)
            obs, reward, terminated, truncated, info = env.step(action)
            total += float(reward)
            diag = info["diagnostics"]
            data.update(
                action=action.tolist(), obs=obs.tolist(), reward=reward,
                puck=[env._puck_x, env._puck_y, env._puck_vx, env._puck_vy],
                joints=env._joints.tolist(), speed=env._joints_v.tolist(),
                touching=bool(env._was_hit), goals=diag["goals_scored"], hits=diag["striker_hits"],
                walls=diag["wall_bounces"], ended=bool(terminated), timeout=bool(truncated),
            )
            frames.append(data)
            if terminated or truncated:
                break
    finally:
        sys.settrace(None)
    assert total == ref["score"] and len(frames) == ref["steps"] and seed == ref["seed"]
    return dict(seed=seed, score=total, initial=initial, frames=frames)


def check(directory):
    commit = verify_sources(directory)
    sys.path.insert(0, str(directory))
    from hl_benchmark.envs import make_env, get_seeds
    from hl_benchmark.evaluate import evaluate_policy
    from hl_benchmark.policies import make_policy
    import numpy
    import gymnasium

    assert Path(evaluate_policy.__code__.co_filename).resolve() == directory / "hl_benchmark/evaluate.py"
    output = dict(commit=commit, python=platform.python_version(), numpy=numpy.__version__,
                  gymnasium=gymnasium.__version__, trials={}, aggregate={})
    seeds = get_seeds("dev")
    assert seeds == list(range(20))
    for kind in MODELS:
        result = evaluate_policy(env_id=ENV, policy_name=kind, split="dev",
                                 ledger_path=None, summary_path=None)
        if result["pass_fail"] != "pass":
            raise RuntimeError(result["error"])
        env = make_env(ENV)
        try:
            agent = make_policy(ENV, kind, action_space=env.action_space)
            runs = [observe(env, agent, s, ref) for s, ref in zip(seeds, result["per_episode"], strict=True)]
        finally:
            env.close()
        goals = sum(run["frames"][-1]["goals"] for run in runs)
        assert goals == result["config"]["diag_goals_scored_sum"]
        output["trials"][kind] = runs
        output["aggregate"][kind] = dict(goals=goals, steps=result["environment_steps"],
                                         mean=result["score_stats"]["mean"])
    return output


if __name__ == "__main__":
    options = argparse.ArgumentParser(description=__doc__)
    options.add_argument("upstream", type=Path, help="Path to the pinned author's checkout")
    args = options.parse_args()
    report = check(args.upstream.resolve())
    print(report["aggregate"], file=sys.stderr)
    with gzip.GzipFile(fileobj=sys.stdout.buffer, mode="wb", compresslevel=1, mtime=0) as buf:
        buf.write(json.dumps(report, separators=(",", ":"), allow_nan=False).encode())
