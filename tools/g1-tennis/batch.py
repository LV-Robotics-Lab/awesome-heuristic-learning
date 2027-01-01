"""Run the four upstream evaluation commands for each of the three champions."""
import argparse
import json
import subprocess
import sys
from pathlib import Path

CASES = [
    (4000, 100, []),
    (5000, 50, ['--max-steps', '4000']),
    (4200, 24, ['--force-stroke', 'backhand']),
    (4300, 24, ['--interval-range', '1.60', '1.80']),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('checkout', type=Path)
    ap.add_argument('output', type=Path)
    args = ap.parse_args()
    out = args.output.resolve() / 'b36'
    out.mkdir(parents=True, exist_ok=True)
    root = args.checkout.resolve()
    policies = sorted(root.glob('policies/champion_*.py'))
    if len(policies) != 3:
        raise ValueError('Expected the three upstream champions')
    for policy in policies:
        for seed, count, extra in CASES:
            dual = seed == 5000
            tag = policy.stem.split('_')[1] + '-' + str(seed)
            dest = out / (tag + '.json')
            if not dest.exists():
                tmp = out / (tag + '.pending.json')
                print(tag, flush=True)
                cmd = [sys.executable, '-B', 'scripts/evaluate.py', '--policy', 'policies/' + policy.name,
                       '--mode', 'selfplay' if dual else 'single', '--episodes', str(count),
                       '--seed-start', str(seed), *extra, '--out-json', str(tmp)]
                with (out / (tag + '.log')).open('w') as log:
                    subprocess.run(cmd, cwd=root, stdout=log, stderr=subprocess.STDOUT, check=True)
                tmp.replace(dest)
            trials = json.loads(dest.read_text())['games' if dual else 'episodes']
            assert sorted(t['seed'] for t in trials) == list(range(seed, seed + count)), dest


if __name__ == '__main__':
    main()
