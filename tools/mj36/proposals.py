"""Regenerate all first actions from the original model's observations offline."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from staged import WEB, RANGE, original


def generate(script, folder, seed, start):
    observed = np.fromfile(folder/f'steps-{seed}.bin', dtype='<f8').reshape(-1, 24)
    scores = np.fromfile(folder/f'scores-{seed}.bin', dtype='<f8').reshape(-1, 1509)
    assert len(observed) == len(scores)
    rng = np.random.default_rng(seed+333)
    phase = 0.
    obs = np.asarray(start[1:])
    rows = []
    for t, (step, values) in enumerate(zip(observed, scores)):
        if t < script.MPC_FAST_SWING_SWITCH_STEP:
            gait = script.MPC_START_SWING_RAW
        elif t < script.MPC_FINAL_SWING_SWITCH_STEP:
            gait = script.MPC_FAST_SWING_RAW
        else:
            gait = script.MPC_FINAL_SWING_RAW
        base, phase = script.asym_pd_cpg_action(gait, obs, phase, script.MPC_PD_KP, script.MPC_PD_KD)
        choices = script.mpc_candidate_actions(np.clip(base, -1, 1), rng, include_random=True)
        assert choices.shape == (509, 6)
        if t == 0:
            first = np.fromfile(folder/f'inputs-{seed}.bin', dtype='<f8')
            assert np.array_equal(choices.ravel(), first)
        top = np.argsort(values[:509])[-8:]
        best = top[np.argmax(values[509:])//125]
        assert np.array_equal(choices[best].astype('f'), step[:6])
        rows.append(np.concatenate([choices.ravel(),top]))
        obs = step[7:]
    result = np.asarray(rows, dtype='<f8')
    result.tofile(folder/f'proposals-{seed}.bin')
    print(seed, len(rows)*509, sha256(result.tobytes()).hexdigest(), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('trace', type=Path)
    parser.add_argument('--seeds', type=int, nargs='+', default=RANGE, choices=RANGE)
    args = parser.parse_args()
    script = original(args.root.resolve())
    starts = json.loads((WEB/'cheetah.json').read_text())['resets']
    for seed in args.seeds:
        generate(script, args.trace, seed, starts[seed-100])
