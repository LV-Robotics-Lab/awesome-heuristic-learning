"""Run the unmodified Python evaluators. Only digests and aggregate scores leave this process."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys

import mujoco as mj
import numpy as np

from native import check_inputs, DEMOS

BALLS = [*DEMOS, 7192103241176224, 7512274662489546, 6769068690463615]
DICE = [0, 3109630861213, 36827279402726, 55198012870139, 68325307983991]


def run(name, seed, mode='standard', probe=None):
    from baoding.simulate import simulate as orbit
    from dice.evaluate import simulate as tumble

    step = mj.mj_step
    command, state, touch = sha256(), sha256(), sha256()
    count = 0
    balls = name in ('clock', 'pinky')

    def record(m, d):
        nonlocal count
        step(m, d)
        # Hash the post-step state separately from the applied position targets.
        command.update(d.ctrl.tobytes())
        state.update(d.qpos.tobytes())
        state.update(d.qvel.tobytes())
        count += 1
        first = m.ngeom - (2 if balls else 1)
        mask, depth = 0, 0.
        for (a, b), dist in zip(d.contact.geom, d.contact.dist):
            if balls or first in (a, b):
                depth = max(depth, -dist)
            if dist <= 0 and min(a, b) < first <= max(a, b):
                mask |= 1 << int(max(a, b) - first)
        touch.update(np.asarray([mask, depth], dtype='<f8').tobytes())
        if probe is not None:
            probe(d, mask, depth)

    mj.mj_step = record
    try:
        result, _ = orbit(name, seed) if balls else tumble(name, seed, mode)
    finally:
        mj.mj_step = step
    assert count == (30000 if balls else 3000)
    return dict(name=name, seed=seed, steps=count, controls=command.hexdigest(),
                states=state.hexdigest(), contacts=touch.hexdigest(), result=result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    check_inputs(args.checkout.resolve())
    records = []
    for name in ('lite', 'paced', 'clock', 'pinky'):
        for seed in DICE if name in ('lite', 'paced') else BALLS:
            row = run(name, seed)
            records.append(row)
            print(name, seed, row['result'], file=sys.stderr, flush=True)
    payload = json.dumps(records, default=lambda n: n.item(), indent=2)
    if args.output:
        args.output.write_text(payload + '\n')
    else:
        print(payload)
