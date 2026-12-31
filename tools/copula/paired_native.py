"""Run the pinned upstream audit with native NumPy draws. One process."""
import argparse
import importlib.util
import json
from pathlib import Path
import sys
from time import monotonic

import mujoco
import numpy as np

from paired import LOGS, digest, load, uniform


def separate_rounding(seed):
    # Use the same PCG64 draws and integer ranges. The paired experiment calls
    # uniform() only on scalars. Simulate its two floating-point operations.
    class Draws:
        def __init__(self):
            self.rng = np.random.Generator(np.random.PCG64(seed))

        def __getattr__(self, name):
            return getattr(self.rng, name)

        def uniform(self, low, high):
            return uniform(self.rng, low, high)

    return Draws()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('copula', type=Path)
    parser.add_argument('audit', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--unfused', action='store_true', help='Match the reference uniform draw rounding')
    args = parser.parse_args()
    root = args.copula.resolve()
    script = args.audit / 'audit_push.py'
    assert digest(script.read_bytes()) == '43965caab544c2e7918392021656e798e67b0382464eb63324b9a8f455a2fe4c'
    assert (mujoco.__version__, np.__version__) == ('4.2.0', '2.5.5')
    for scale in LOGS:
        load(root, args.audit, scale)
    spec = importlib.util.spec_from_file_location('audit_push', script)
    audit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(audit)
    # The original instructions copy the audit beside sim/. Keep both checkouts
    # untouched and point its file reader at the same evaluator instead.
    sys.path.insert(0, str(root))
    audit.FILE = root / 'sim/eval.py'
    if args.unfused:
        # Only this one-process diagnostic changes the sampler. No writes to
        # either project or changes to the plant, policy, checks or outcomes.
        np.random.default_rng = separate_rounding
    started = monotonic()
    count = 0
    with args.output.open('x') as out:
        for scale in LOGS:
            trials = [audit.make_trial(flip, scale) for flip in (False, True)]
            for seed in range(scale * 10000, scale * 10000 + 100):
                for rev, run in enumerate(trials):
                    result = run(('jepa_perturb', seed, 'JEPA'))
                    out.write(json.dumps(dict(force=scale, flip=bool(rev), result=result)) + '\n')
                    out.flush()
                    count += 1
                    if count % 20 == 0:
                        print(count, round(monotonic()-started, 1), flush=True)


if __name__ == '__main__':
    main()
