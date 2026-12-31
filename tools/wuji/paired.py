"""Rerun the two published dice controllers on the full paired test set."""
import argparse
import hashlib
import json
from pathlib import Path
import platform
import sys

import mujoco
import numpy as np

from native import check_inputs, PIN
from reference import run


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('checkout', type=Path)
    ap.add_argument('output', type=Path, help='Scratch file for per-run digests and metrics')
    args = ap.parse_args()
    source = args.checkout.resolve()
    check_inputs(source)
    import verify
    from dice.simulate import draw
    files = source / 'results/dice/paced'
    seeds = json.loads((files / 'test.json').read_text())['seeds']
    assert len(set(seeds)) == 256
    records = []
    for name in ('lite', 'paced'):
        for mode in ('standard', 'stress'):
            rows = verify.trials(name, 'paced', mode)
            assert [int(r['seed']) for r in rows] == seeds
            for j, (row, seed) in enumerate(zip(rows, seeds), 1):
                start = draw(seed, mode == 'stress')
                reset = [*start.pos, np.cos(start.yaw / 2), 0., 0., np.sin(start.yaw / 2)]
                assert np.allclose([*(start.pos * 1000), np.rad2deg(start.yaw)],
                                   [float(row[k]) for k in ('x_mm', 'y_mm', 'z_mm', 'yaw_deg')],
                                   atol=1e-10, rtol=0)
                trial = run(name, seed, mode)
                published = {k: row[k] if isinstance(v, str) else float(row[k])
                             for k, v in trial['result'].items()}
                trial.update(mode=mode, number=j, reset=reset, published=published)
                records.append(trial)
                if j % 32 == 0:
                    print(name, mode, j, file=sys.stderr, flush=True)
    meta = dict(commit=PIN, python=platform.python_version(), mujoco=mujoco.__version__,
                numpy=np.__version__, architecture=platform.machine(),
                published_sha256=hashlib.sha256((files / 'trials.csv').read_bytes()).hexdigest())
    args.output.write_text(json.dumps(dict(meta=meta, records=records), allow_nan=False,
                                      default=lambda n: n.item(), separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
