"""Run the checked-in Python evaluator with a transparent policy-phase recorder."""
from collections import Counter
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import argparse
import json
import sys

from prepare import plans, TASKS, POLICIES, EARLIER_MISS


def load_policy(root, key):
    spec = spec_from_file_location(key, root/POLICIES[key][0])
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.Policy


def run(root, key, revision, seed, shifted):
    from sim import policy, eval as benchmark
    from eval import shifted as displaced
    Original = load_policy(root, revision)
    calls = Counter()
    log = sha256()
    first, phases = [], []

    class Observed(Original):
        def plan(self, p, M):
            calls['plan'] += 1
            return super().plan(p, M)

        def step(self, q, v, p, M):
            cmd = super().step(q, v, p, M)
            # Compact branch comparison, independent of rounded pose scores.
            if not first:
                first.extend(cmd)
            if not phases or phases[-1][1:] != (self.phase, self.i):
                phases.append((calls['step'], self.phase, self.i))
            log.update(f'{self.phase},{self.i},{self.n}\n'.encode())
            calls['step'] += 1
            return cmd

    old = (policy.Policy, displaced.Policy)
    try:
        policy.Policy = displaced.Policy = Observed
        task = TASKS[key]
        if shifted:
            result = displaced.run((task, seed, 5.0))
            del result['task'], result['offset_mm']
        else:
            result = benchmark.trial((task, seed, 'JEPA'))
    finally:
        policy.Policy, displaced.Policy = old
    return dict(task=key, revision=revision, seed=seed, shifted=shifted, result=result,
                first=first, calls=dict(calls), phase_digest=log.hexdigest(), transitions=len(phases))


def cases(seeds):
    for key in TASKS:
        for i in [0, 500] + ([1, 501] if key in ('disturb', 'cube') else []):
            yield key, 'center', seeds[key][i], i >= 500
    for i in [1000, 1001, 1004, seeds['cube'].index(32808457665634)]:
        for revision in POLICIES:
            yield 'cube', revision, seeds['cube'][i], True
    for revision in POLICIES:
        yield 'cube', revision, seeds['cube'][1000], False
    yield 'pods', 'center', EARLIER_MISS, False
    # Two sensitive starts in the historical development suite.
    yield 'cube', 'fixed', 93274951783776, True
    yield 'cube', 'measured', 141849536572822, True


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    root = args.checkout.resolve()
    seeds = plans(root)
    records = []
    for case in cases(seeds):
        row = run(root, *case)
        print(*case, row['result'], file=sys.stderr, flush=True)
        records.append(row)
    payload = json.dumps(records, indent=2) + '\n'
    if args.output:
        args.output.write_text(payload)
    else:
        print(payload, end='')
