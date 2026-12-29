"""Run the original Ant controller in EnvPool and capture a private test fixture."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys

import envpool
import mujoco
import numpy as np

from gait import Gait, recorded


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("upstream", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--episodes", type=int, choices=[1, 5], default=1)
    parser.add_argument("--gait", type=int, nargs="?", const=10, help="Test a recorded pre-MPC gait by log line")
    parser.add_argument("--noise", action="store_true", help="Also export the first episode's 7.6M normal draws")
    args = parser.parse_args()
    root = args.upstream.resolve() / "mujoco/ant"
    if args.gait is not None and args.gait not in recorded(root):
        parser.error("Choose a unique trial from 1, 3–11")
    assert envpool.__version__ == "1.1.1"
    assert np.__version__ == "1.26.4"
    assert mujoco.__version__ == "3.15.0"
    assert sha256((root / "heuristic_ant.py").read_bytes()).hexdigest() == (
        "8a6e200f91d9392e7f752469c3266673dabac1ea3ee7bb50636a2e2ce934514c")
    assert sha256((root / "ant_envpool.xml").read_bytes()).hexdigest() == (
        "e2de8745656b2e7046718d4bd3264d18deb802739033d287d7bdcf20f925a0b5")
    sys.path.insert(0, str(root))
    import heuristic_ant as mod

    args.output.mkdir(parents=True, exist_ok=True)
    if args.noise:
        np.random.default_rng(12).standard_normal(1000 * 95 * 10 * 8).tofile(args.output / "norms.bin")
    env = envpool.make_gym("Ant-v5", num_envs=1, batch_size=1, seed=0, max_episode_steps=1000)
    if args.gait is not None:
        trial = recorded(root)[args.gait]
        agent = Gait(mod, trial["params"])
    else:
        agent = mod.MpcResidualAntAgent(mod.AntPolicyConfig(mujoco_xml_path=str(root / "ant_envpool.xml")))
        evaluate = agent._rollout_objective

        def trace(obs, plan):
            value = evaluate(obs, plan)
            candidates.append(value)
            return value

        agent._rollout_objective = trace
    starts = []
    candidates = []
    prefix = "gait" if args.gait else "mpc"
    try:
        for episode in range(args.episodes):
            obs, _ = mod.reset_env_with_info(env)
            agent.reset()
            score = 0.0
            filename = prefix + (".jsonl" if episode == 0 else f"-{episode + 1}.jsonl")
            with (args.output / filename).open("w") as f:
                for i in range(1000):
                    candidates.clear()
                    initial = obs[0, :27].copy().tolist()
                    action = agent.act(obs)
                    assert len(candidates) == (0 if args.gait else 96)
                    obs, reward, done, info = mod.step_env(env, action)
                    score += reward
                    x, y = float(info["x_position"][0]), float(info["y_position"][0])
                    row = dict(obs=initial, u=action.tolist(), score=score, winner=int(np.argmax(candidates)) if candidates else None,
                               obj=candidates, x=x, y=y)
                    if i == 0:
                        # The observation omits world x and y. EnvPool exposes displacement
                        # over one 50 ms action, allowing recovery of the two reset offsets.
                        row["start"] = [x - float(info["x_velocity"][0]) * .05,
                                        y - float(info["y_velocity"][0]) * .05, *initial]
                        starts.append(row["start"])
                    f.write(json.dumps(row, separators=(",", ":"), allow_nan=False) + "\n")
                    if (i + 1) % 250 == 0 or done:
                        f.flush()
                        print(episode + 1, i + 1, score, flush=True)
                    if done:
                        break
            assert i == 999 and done
            if args.gait:
                assert score == trial["scores"][episode], (episode, score, trial["scores"][episode])
                assert x == trial["x_positions"][episode], (episode, x, trial["x_positions"][episode])
    finally:
        env.close()
    (args.output / "starts.json").write_text(json.dumps(starts) + "\n")


if __name__ == "__main__":
    main()
