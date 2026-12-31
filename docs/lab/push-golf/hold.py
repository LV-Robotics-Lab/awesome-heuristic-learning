"""Gallery implementation of the fixed-horizon test in results/agents/pusht_min.json.

The upstream 283-byte play function runs unchanged. Its standalone hold_runner.py
was not included in the release. This follows the author's documented rule.
"""
import numpy as np


def episode(seed, env, play):
    o, _ = env.reset(seed=seed)
    for t in range(300):
        o, r, term, trunc, info = env.step(np.clip(np.asarray(play(o), np.float32), 0, 512))
    env.close()
    return dict(seed=seed, success=bool(term), steps=t + 1)
