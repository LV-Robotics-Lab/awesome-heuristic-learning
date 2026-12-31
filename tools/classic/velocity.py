"""Run the velocity-only rule from https://x.com/yiyeguhu/status/2138380713531679050."""
import csv
import sys
import gymnasium as gym
import numpy as np


def run(out):
    env = gym.make("MountainCarContinuous-v0")
    writer = csv.writer(out, lineterminator='\n')
    writer.writerow(('seed', 'position', 'velocity', 'steps', 'return', 'goal'))
    try:
        for seed in range(1000):
            obs, _ = env.reset(seed=seed)
            start = env.unwrapped.state.copy()
            score = 0.
            for n in range(1, env.spec.max_episode_steps+1):
                v = float(obs[1])
                u = np.sign(v) * min(0.25, 0.03 + 20.5718254 * abs(v) ** 1.5)
                obs, r, goal, limit, _ = env.step(np.array([u], dtype=np.float32))
                score += r
                if goal or limit:
                    break
            writer.writerow((seed, *start, n, score, int(goal)))
    finally:
        env.close()


if __name__ == "__main__":
    run(sys.stdout)
