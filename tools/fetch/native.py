"""Run the pinned Fetch Controller through the public Gymnasium API."""
import argparse
import json
from pathlib import Path
from collections import Counter
from statistics import median

import gymnasium as gym
import gymnasium_robotics
import numpy as np
from refs import TASKS, verify, reference


def run(env, controller, seed, record):
    obs, _ = env.reset(seed=seed)
    start = obs['achieved_goal'].copy()
    goal = obs['desired_goal'].copy()
    delta = goal[:2] - start[:2]
    distance = np.linalg.norm(delta)
    known = np.array([float(record[k]) for k in ('x', 'y', 'L', 'dx', 'dy')])
    if not np.allclose([*start[:2], distance, *(delta / distance)], known, rtol=0, atol=1e-13):
        raise ValueError(f'Start geometry mismatch at {seed}')
    first, hits, score = -1, 0, 0
    phases = []
    initial = obs['observation'].tolist()
    for step in range(1, 51):
        action = controller(obs)
        if action.dtype != np.float64 or action.shape != (4,):
            raise ValueError('Expected original four-component float64 action')
        if not phases or phases[-1][1] != controller.phase:
            phases.append((step, controller.phase))
        obs, reward, terminated, truncated, info = env.step(action)
        if terminated or bool(truncated) != (step == 50):
            raise ValueError('Unexpected episode length')
        success = int(info['is_success'])
        score += float(reward)
        if success:
            hits += 1
            if first == -1:
                first = step
    gap = float(np.linalg.norm(obs['achieved_goal'] - goal))
    return dict(steps=step, first=first, final=success, ever=int(hits > 0), hit_steps=hits,
                reward=score, distance=gap, phases=phases, goal=goal.tolist(),
                initial=initial, observation=obs['observation'].tolist())


def main(checkout, output):
    src = verify(checkout)
    records = reference(src)
    ns = {}
    exec(compile((src / 'arm.py').read_bytes(), 'arm.py', 'exec'), ns)
    cls = ns['Controller']
    gym.register_envs(gymnasium_robotics)
    with output.open('x', encoding='utf-8') as out:
        for task, (name, _, start, count, versions) in TASKS.items():
            env = gym.make(name)
            try:
                for version in versions:
                    metrics, first = Counter(), []
                    worst = 0
                    for seed in range(start, start + count):
                        ref = records[task, version, seed]
                        row = run(env, cls(task, version), seed, ref)
                        row.update(task=task, version=version, seed=seed)
                        for k in ('steps', 'first', 'final', 'ever', 'hit_steps', 'reward'):
                            if row[k] != float(ref[k] or -1):
                                raise ValueError(f'{task} {version} {seed} {k} diverged')
                        metrics.update({k: row[k] for k in ('final', 'ever')})
                        if row['ever']:
                            first.append(row['first'])
                        worst = max(worst, abs(row['distance'] - float(ref['distance'])))
                        out.write(json.dumps(row, separators=(',', ':'), allow_nan=False) + '\n')
                    print(task, version, count, dict(metrics), 'median first hit', median(first),
                          'max distance error', worst, flush=True)
                    out.flush()
            finally:
                env.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    main(**vars(args))
