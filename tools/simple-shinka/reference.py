"""Run the released 699-byte policy in its pinned BipedalWalker environment."""
import csv
import hashlib
import importlib.metadata
import json
from pathlib import Path
import sys

import gymnasium as gym
import numpy as np

SEEDS = (0,1,2)
DIGEST = "59db39b083718f8da2e1d920ad9f53f53b540a6aa7c978a0b0c800328e4d517e"


def run(policy, seed, output):
    env = gym.make("BipedalWalker-v3", max_episode_steps=6000)
    try:
        s,_ = env.reset(seed=seed)
        x0 = env.unwrapped.hull.position.x
        score = 0.
        frames = []
        for i in range(6000):
            action = [max(-1.,min(1.,float(a))) for a in policy(list(s))]
            before = s
            s, r, done, truncated, _ = env.step(action)
            score += r
            frames.append([*before,*action,r,env.unwrapped.hull.position.x,*s])
            if done or truncated:
                break
        np.asarray(frames, dtype="<f8").tofile(output/f"{seed}.bin")
        x = env.unwrapped.hull.position.x
        return seed, i+1, x-x0, score, x>190*14/30
    finally:
        env.close()


if __name__ == "__main__":
    for name,v in [('numpy','2.3.5'),('gymnasium','1.2.3'),('Box2D','2.3.10'),('pygame','2.6.1')]:
        assert importlib.metadata.version(name)==v
    path = Path(sys.argv[1])
    output = Path(sys.argv[2])
    raw = path.read_bytes()
    if len(raw)!=699 or hashlib.sha256(raw).hexdigest()!=DIGEST:
        raise ValueError("Expected pinned policy.py")
    scope = {}
    exec(compile(raw, str(path), 'exec'), scope)
    streams = []
    writer = csv.writer(sys.stdout, lineterminator='\n')
    writer.writerow(['seed','steps','distance','return','finish'])
    for seed in SEEDS:
        state = np.random.default_rng(seed).bit_generator.state["state"]
        streams.append([str(state["state"]),str(state["inc"])])
        writer.writerow(run(scope["main"],seed,output))
    (output/"streams.json").write_text(json.dumps(streams,separators=(',',':'))+'\n')
