"""Record six native action sequences for the independent physics check."""
import argparse
import json
from pathlib import Path

import gymnasium as gym
import gymnasium_robotics
import numpy as np
from refs import reference, verify

CASES = ((1, 60424), (8, 60138), (1, 60169), (8, 60278), (1, 60014), (8, 60014))


def generate(checkout, output):
    src = verify(checkout)
    records = reference(src)
    ns = {}
    exec(compile((src / 'arm.py').read_bytes(), 'arm.py', 'exec'), ns)
    gym.register_envs(gymnasium_robotics)
    env = gym.make('FetchSlide-v4')
    pairs = []
    try:
        for revision, seed in CASES:
            obs, _ = env.reset(seed=seed)
            controller = ns['Controller']('slide', revision)
            steps = []
            for _ in range(50):
                action = controller(obs)
                obs, _, _, _, _ = env.step(action)
                data = env.unwrapped.data
                steps.append([action.tolist(), obs['achieved_goal'].tolist(),
                              data.qpos.tolist(), data.qvel.tolist()])
            gap = float(np.linalg.norm(obs['desired_goal'] - obs['achieved_goal']))
            if abs(float(records['slide', revision, seed]['distance']) - gap) > 1e-10:
                raise ValueError('Run the full native panel first and inspect the difference')
            pairs.append(dict(revision=revision, seed=seed, native=gap, steps=steps))
    finally:
        env.close()
    with output.open('x') as f:
        json.dump(pairs, f, allow_nan=False, separators=(',', ':'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('output', type=Path)
    generate(**vars(parser.parse_args()))
