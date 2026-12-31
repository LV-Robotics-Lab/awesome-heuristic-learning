"""Join by task, plan, seed, arm and submitted policy. Report unmatched verdicts."""
import argparse
from collections import defaultdict
import csv
import hashlib
import json
import math
from pathlib import Path
from statistics import median

from arm import inputs, trials

LEDGERS = {
    'robust-2862': ('robust', '10b4526c57ff96ff1a86338ce154007800feb49d4b48b17cfde522c1b5d8194b'),
    'robust': ('masked', '22cd0d5406df5a5738c6520eb229ae8b6afed0a8f4d9ddaa6d7e1087254cd6df')
}
KEY = ['layout', 'task', 'seed', 'arm', 'revision']


def published(root):
    results = {}
    for path, (rev, digest) in LEDGERS.items():
        data = (root / 'results/arm-colour' / f'{path}.jsonl').read_bytes()
        assert hashlib.sha256(data).hexdigest() == digest, path
        for line in data.splitlines():
            r = json.loads(line)
            k = (r['plan'], r['task'], str(r['seed']), r['arm'], rev)
            assert k not in results
            results[k] = (int(r['ok']), r['steps'])
    return results


def load(path):
    items = {}
    with path.open() as f:
        for r in csv.DictReader(f):
            key = tuple(r[x] for x in KEY)
            assert key not in items and r['ok'] in ['0', '1'] and None not in r
            items[key] = r
    return items


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('updated', type=Path)
    ap.add_argument('work', type=Path)
    ap.add_argument('output', type=Path)
    a = ap.parse_args()
    records = published(a.updated)
    plans = inputs(a.updated)
    groups = defaultdict(list)
    distances = defaultdict(list)
    out = []
    for name in ('ear', 'spot'):
        cpu = load(a.work / f'{name}.csv')
        web = load(a.work / f'{name}-chrome.csv')
        wanted = [(layout, r['task'], str(r['seed']), arm, rev)
                  for layout, arm, r in trials(plans, name) for rev in ['robust', 'masked']]
        assert len(wanted) == len(cpu) == len(web) and set(wanted) == cpu.keys() == web.keys()
        for k in wanted:
            layout, task, seed, arm, rev = k
            p = layout.split('-')[0]
            report = records.get((p, task, seed, arm, rev), ('', ''))
            n, b = cpu[k], web[k]
            native, chrome = int(n['ok']), int(b['ok'])
            assert not b['error'] or not chrome
            if name == 'ear':
                assert b['branch'] == 'earbud' and b['selected']
                assert int(b['bright']) >= int(b['selected']) > 0
                if rev == 'masked':
                    before = web[(*k[:-1], 'robust')]
                    # Check whether either program changed the view before grasping.
                    for col in ['images', 'bright']:
                        assert before[col] == b[col], (k, col)
                    distances[arm].append(math.dist(
                        [float(before[c]) for c in ['x_mm', 'y_mm']],
                        [float(b[c]) for c in ['x_mm', 'y_mm']]))
            group = (p, arm, rev) if name == 'ear' else ('spot', task, rev)
            groups[group].append((native, chrome, report[0]))
            out.append([*k, *report, native, n['steps'], chrome, b['steps'],
                        *[b[f] for f in ['error', 'branch', 'line', 'bright', 'selected',
                                        'x_mm', 'y_mm', 'images']]])
    with a.output.open('w') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow([*KEY, 'published_pass', 'published_steps', 'native_pass', 'native_steps',
                    'chrome_pass', 'chrome_steps', 'chrome_error', 'branch', 'branch_line',
                    'bright', 'selected', 'x_mm', 'y_mm', 'cameras_at_step'])
        w.writerows(out)
    for arm, offsets in sorted(distances.items()):
        print(arm, 'target moved', sum(d > 0 for d in offsets), '/', len(offsets),
              'median displacement (mm)', round(median(offsets), 1))
    for key, values in groups.items():
        print(*key, 'native / chrome / shared passes', sum(r[0] for r in values),
              sum(r[1] for r in values), sum(i * j for i, j, _ in values), '/', len(values))
    compared = [(i, j, a) for g in groups.values() for i, j, a in g if a != '']
    print('published verdict matches', sum(i == a for i, _, a in compared),
          sum(j == a for _, j, a in compared), '/', len(compared))
    print('native / chrome disagreements', sum(i != j for g in groups.values() for i, j, _ in g))


if __name__ == '__main__':
    main()
