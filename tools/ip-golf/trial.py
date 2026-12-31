"""Out-of-protocol trials. Change exactly one actuator input after casting it."""
import argparse
import json
from pathlib import Path
import sys

import gymnasium as gym
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from package import TASK, ENTRY, checked, FIRST

CASES = [
    (FIRST, 0, -3), (FIRST, 0, 3), (851028023, 0, -3), (851028023, 0, 3),
    (851027641, 0, 3), (851027641, 0, -3), (FIRST, 49, -1), (FIRST, 49, 1),
    (FIRST, 499, 0), (FIRST, 999, 3), (851028023, 949, -3), (851028023, 939, -3),
    (FIRST, 849, -3), (FIRST, 850, -3),
]


def trial(root, episode, seed, step, command):
    make = gym.make
    turns = []
    output = {"seed": seed, "step": step, "command": command}

    def capture(name):
        env = make(name)
        advance = env.step

        def substitute(a):
            policy = a.item()
            actual = a if len(turns) != step else np.array([command], dtype=np.float32)
            obs, r, term, trunc, info = advance(actual)
            turns.append([policy, actual.item(), *obs.tolist(), r, bool(term), bool(trunc)])
            return obs, r, term, trunc, info

        env.step = substitute
        return env

    gym.make = capture
    try:
        output.update(episode((TASK, str(root / ENTRY), seed)))
    finally:
        gym.make = make
    output["affected"] = turns[step:]
    if len(turns) != output["steps"] or not output["affected"]:
        raise RuntimeError("Override was not reached")
    return output


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("output", type=Path)
    args = p.parse_args()
    source, _ = checked(args.checkout)
    namespace = {"__name__": "common"}
    exec(compile(source["common.py"], "common.py", "exec"), namespace)
    trials = [trial(args.checkout, namespace["episode"], *case) for case in CASES]
    args.output.write_text(json.dumps(trials, allow_nan=False) + "\n")
    for r in trials:
        print(r["seed"], r["step"] + 1, r["command"], r["steps"], r["ret"], r["success"])
