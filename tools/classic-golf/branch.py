"""Scalar changes at five observed points, re-evaluated on unmodified native Gymnasium."""
import json
from pathlib import Path
import runpy

import gymnasium as gym
import numpy as np

checked = runpy.run_path(str(Path(__file__).with_name("native.py")))["checked"]
space = {"__name__": "common"}
exec(compile(checked("common.py.txt"), "common.py", "exec"), space)


def trial(task, seed, at, chosen, horizon):
    ns = {}
    exec(compile(checked(task + ".py.txt"), task + ".py", "exec"), ns)
    play = ns["play"]

    def roll(alternate):
        with gym.make(space["CLASSIC"][task][0]) as env:
            o, _ = env.reset(seed=seed)
            actions = env.action_space
            samples = []
            for j in range(at + horizon):
                raw = chosen if alternate and j == at else play(o)
                a = int(raw) if hasattr(actions, "n") else np.clip(
                    np.asarray(raw, np.float32).reshape(actions.shape), actions.low, actions.high)
                o, r, term, trunc, _ = env.step(a)
                if j >= at:
                    samples.append([[float(x) for x in env.unwrapped.state], float(np.asarray(a).item()),
                                    float(r), bool(term), bool(trunc)])
                if term or trunc:
                    break
            return samples

    normal, changed = roll(False), roll(True)
    assert changed[0][1] != normal[0][1]
    return dict(task=task, seed=seed, at=at, chosen=chosen, n=horizon, normal=normal, changed=changed)


if __name__ == "__main__":
    print(json.dumps([
        trial("cartpole", 300130, 5, 1, 24),
        trial("acrobot", 300130, 1, 2, 12),
        trial("mountaincar", 300000, 64, 1, 24),
        trial("mountaincar-cont", 300000, 131, -1, 24),
        trial("pendulum", 300000, 170, -2, 24),
    ]))
