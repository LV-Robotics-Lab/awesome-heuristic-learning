"""Capture native JEPA RGB probe commands up to the first specified tool height.

Run with a decoded, manually reviewed Tang policy and the pinned YQ probes.py.
The compressed comparison file is test-only and must stay outside docs/.
"""
import argparse
import base64
import gzip
import hashlib
import json
import math
from pathlib import Path
import random
import types

import numpy as np

POLICY = "30a532c19f684ade7fa4c35daf10e6611bf509d29b1ed4a11a038cab75569aee"
PROBES = "6402cba55cbae6da38d64b5d070769702174fd423bf3a4a21d7d628c7a0a77ee"


def verified(path, expected):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError("Unrecognized file " + str(path))
    return raw.decode("utf-8")


class Capture:
    def __init__(self, policy):
        self.policy = policy

    def begin(self):
        self.commands, self.head = [], []
        self.lost, self.wrist, self.fk_calls = None, None, 0

    def act(self, task, obs, memory):
        if not memory or not memory[0]:
            self.head.append(hashlib.sha256(obs["rgb_head"]).hexdigest())
        if 5 in memory and memory[5][0] <= len(memory[0]) <= memory[5][1]:
            self.wrist = hashlib.sha256(obs["rgb_left"]).hexdigest()
        out = self.policy.act(task, obs, memory)
        if memory.get(5) == (0, -1) and self.lost is None:
            self.lost = len(self.commands)
        self.commands.append(out.copy())
        self.memory = memory
        return out

    def fk(self, q):
        # Only the probe's terminal queue scan passes through this method.
        # Calls within the controller still use its own global fk().
        self.fk_calls += 1
        return self.policy.fk(q)

    def observation(self):
        assert self.fk_calls > 0
        rows = self.commands + self.memory[0][:self.fk_calls-1]
        q = np.asarray(rows, dtype="<f8")
        assert q.shape == (len(rows), 16) and np.isfinite(q).all()
        return dict(head=self.head, lost=self.lost, wrist=self.wrist,
                    scanned=self.fk_calls, commands=len(rows),
                    q=base64.b64encode(q.tobytes()).decode("ascii"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("policy", type=Path)
    ap.add_argument("probes", type=Path)
    ap.add_argument("output", type=Path)
    args = ap.parse_args()
    policy = types.ModuleType("policy")
    code = verified(args.policy, POLICY)
    raw = verified(args.probes, PROBES)
    exec(compile(code, str(args.policy), "exec"), vars(policy))
    capture = Capture(policy)
    # Avoid the upstream launcher and the two unrelated policy packages.
    part = raw[raw.index("TASKS = ("):raw.index("def state_probe")]
    part += raw[raw.index("# Ray intersection"):raw.index("if __name__")]
    scope = dict(tang=capture, PATHS=["tang"], np=np, random=random, math=math,
                 cloud_probe=None, state_probe=None)
    exec(compile(part, str(args.probes), "exec"), scope)
    probe = scope["rgb_probe"]
    seen = []

    def observe(*a):
        capture.begin()
        point = probe(*a)
        seen.append(capture.observation())
        return point

    scope["rgb_probe"] = observe
    total = commands = 0
    with gzip.open(args.output, "xt", compresslevel=2) as out:
        for case in scope["cases"]():
            seen.clear()
            row = scope["check"](case)
            if "error" in row or len(seen) != 2:
                raise RuntimeError(row)
            row.update(seed=str(row["seed"]), runs=seen)
            print(json.dumps(row, separators=(",", ":"), allow_nan=False), file=out)
            total += 1
            commands += sum(run["commands"] for run in seen)
    assert total == 500
    print(total, "pairs", commands, "joint vectors")


if __name__ == "__main__":
    main()
