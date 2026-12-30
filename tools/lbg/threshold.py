"""Independent Gymnasium checks of treeyeert's published controller and clock ablations."""
from hashlib import sha256
from pathlib import Path
from statistics import mean
import json
import sys

import gymnasium as gym
import numpy as np

SOURCE = Path(__file__).resolve().parents[2] / 'docs/lab/classic/threshold.py.txt'
SEEDS = range(1000,1050)


def evaluate(env, raw, k, motor):
    steps, flips, hits, tapes, scores = [], [], [], [], []
    env.unwrapped.AVAIL_TORQUE = [-motor,0.,motor]
    for seed in SEEDS:
        obs, _ = env.reset(seed=seed)
        score, tape, switches = 0, [], []
        for t in range(500):
            # Shift only the comparison against the constant 52. The six-line
            # program uses the clock nowhere else. None bypasses that branch.
            tau = t+52-k if k is not None else 0
            a = raw(obs, tau)
            if a != raw(obs, 0):
                switches.append(t)
            tape.append(a)
            obs, r, terminal, cap, _ = env.step(a)
            score += int(r)
            if terminal or cap:
                break
        flips.append(switches)
        steps.append(len(tape))
        scores.append(score)
        hits.append(int(terminal))
        tapes.append(bytes(tape))
    return dict(threshold=k, motor=motor, reached=sum(hits), mean_steps=mean(steps),
                changes=sum(map(len,flips)), reward=sum(scores), ticks=sum(steps),
                sha256=sha256(b''.join(tapes)).hexdigest()), [
        dict(seed=seed,steps=n,flips=changes,score=s,terminal=hit,actions=tape.hex())
        for seed,n,changes,s,hit,tape in zip(SEEDS,steps,flips,scores,hits,tapes)]


def main(dest):
    assert gym.__version__ == '1.2.3' and np.__version__ == '1.26.4'
    src = SOURCE.read_bytes()
    assert sha256(src).hexdigest() == '7fad4a54100e74b19f831124c83029e0770cc5aae808b6e6e9a626e6cde16ab0'
    ns = {}
    exec(compile(src, str(SOURCE), 'exec'), ns)
    env = gym.make('Acrobot-v1')
    rows, examples = [], {}
    try:
        for strength in [1,1.1]:
            for k in [52,None]+[x for x in range(76) if x!=52]:
                result, runs = evaluate(env, ns['action'], k, strength)
                if k in (52,None,21):
                    examples[str(strength)+'-'+str(k)] = runs
                    print(result,flush=True)
                rows.append(result)
    finally:
        env.close()
    dest.write_text(json.dumps(dict(seeds=list(SEEDS),summary=rows,examples=examples),indent=2)+'\n')


if __name__ == '__main__':
    if sys.argv[2:] == ['--rounded']:
        from rounding import fixed_rounding
        fixed_rounding()
    else:
        assert len(sys.argv) == 2
    main(Path(sys.argv[1]))
