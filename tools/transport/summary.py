"""Check paired coverage and summarize the checked native/browser results using the standard library."""
from csv import DictReader
from pathlib import Path
from statistics import mean, median
import re
import sys

PANEL = {7201: 50, 7202: 50, 7203: 50, 9300: 70}
METHODS = ('hold', 'vmas')


def summarize(root):
    scores = {}
    for name in ('results', 'mass-swap'):
        with (root / (name+'.csv')).open(newline='') as f:
            rows = list(DictReader(f))
        assert len(rows) == 1024
        for r in rows:
            seed, index, m = (int(r[k]) for k in ('seed', 'episode', 'mass'))
            key = (seed, index, r['method'], m)
            expected = PANEL[seed] if name == 'results' else 120-PANEL[seed]
            assert m == expected and key not in scores
            assert 0 <= index < 128 and r['method'] in METHODS
            assert re.fullmatch('[a-f0-9]{64}', r['trajectory_sha256'])
            assert r['done'] in ('0','1') and 1 <= int(r['steps']) <= 1900
            assert int(r['steps']) == 1900 or int(r['done']) == 1
            scores[key] = int(r['steps']), int(r['done']), float(r['reward'])
        for m in (50, 70):
            for method in METHODS:
                sample = [r for r in rows if r['method'] == method and int(r['mass']) == m]
                early = sum(int(r['steps']) <= 1300 for r in sample)
                deliveries = sum(int(r['done']) for r in sample)
                print(f'{name} m={m} {method} n={len(sample)} by1300={early} by1900={deliveries} '
                      f'capped={mean(int(r["steps"]) for r in sample):.3f} '
                      f'return={mean(float(r["reward"]) for r in sample):.5f}')
    for method in METHODS:
        diffs = [scores[seed,i,method,70][0]-scores[seed,i,method,50][0]
                 for seed in PANEL for i in range(128)]
        print(f'{method} mass 70 minus 50, capped steps. Mean {mean(diffs):.3f}, median {median(diffs):.1f}, '
              f'longer {sum(d > 0 for d in diffs)}, shorter {sum(d < 0 for d in diffs)}, ties {diffs.count(0)}')


if __name__ == '__main__':
    summarize(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent)
