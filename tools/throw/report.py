"""Compare each browser trial to the pinned release's logs, including misses."""
import csv
import json
from collections import Counter
from pathlib import Path
import sys

source, browser = map(Path, sys.argv[1:3])
here = Path(__file__).resolve().parent
practice = json.loads((source / 'experiments/transfer/trial/frozen.json').read_text())


def rows(path):
    return map(json.loads, path.read_text().splitlines())


def archived(row):
    if 'log' in row:
        events = ((event[0], event[2], event[3] if len(event) > 3 else None)
                  for event in row['log'] if event[1] == 1)
    else:
        events = ((round(event['t'] * 100), event['type'],
                   round(event.get('value', 0) * 1000, 3)) for event in row['events'])
    score = dict(end=row.get('end', row.get('endTick')), success=row['success'],
                 swing=None, open=None, rimMm=None)
    if not row['success']:
        score['reason'] = row['reason']
    for tick, kind, value in events:
        if kind == 'swing':
            score['swing'] = tick
        if kind == 'release':
            score['open'] = tick
        if kind == 'rim':
            score['rimMm'] = value
    return score


cases = {(r['suite'], r['id']): r for r in rows(source / 'tools/fixed-wait/rows.jsonl')}
observed = list(rows(browser))
out = {(r['task'], r['layout'], r['revision']): r for r in observed}
assert len(out) == len(observed) == 869
learned = out['practice', 1, 'learn']
assert learned['fit'] == practice['fit']
assert learned['prior']['reason'] == practice['score']['reason']
assert abs(learned['prior']['error'] - practice['score']['error']) < 1e-9
assert Counter(map(tuple, learned['validation'])) == {(False, True): 1, (True, True): 5}
for name in ('end', 'open', 'swing', 'success', 'rimMm'):
    assert learned[name] == out['practice', 1, 'after'][name]
    assert learned[name] == out['practice', 1, 'wait'][name]
assert learned['swing'] == out['practice', 1, 'before']['swing'] + 14
revisions = ['before', 'wait', 'after', 'hand']
metrics = ['success', 'swing', 'open', 'rimMm', 'end', 'reason']
records = []
for group, task, size in [('transfer', 'single', 96), ('film-test', 'pair', 120)]:
    file = source / 'experiments' / group / 'trial/rows.jsonl'
    original = {x['id']: x['scores'] for x in rows(file)}
    shifted = Counter()
    gained = Counter()
    assert len(original) == size
    for i in range(1, size + 1):
        idx = f'{i:03d}'
        refs = cases[group, idx]
        for name, stats in original[idx].items():
            if name != 'hand':
                assert archived(stats) == refs[name], (task, i, name)
        refs['hand'] = archived(original[idx]['hand'])
        for revision in revisions:
            reference, result = refs[revision], out[task, i, revision]
            if result['rimMm'] is not None:
                result['rimMm'] = round(result['rimMm'], 3)
            if result['success']:
                del result['reason']
            diff = [k for k in metrics if reference.get(k) != result.get(k)]
            row = {'task': task, 'layout': idx, 'policy': revision}
            for k in metrics:
                row['published_' + k] = reference.get(k)
                row['browser_' + k] = result.get(k)
            records.append({**row, 'differences': ' '.join(diff)})
        base, wait, fitted = [out[task, i, revision] for revision in revisions[:3]]
        if base['swing'] is not None:
            assert wait['swing'] - base['swing'] == 14
            shifted[fitted['swing'] - base['swing']] += 1
        gained[wait['success'], fitted['success']] += 1
    print(task, 'passes', {p: sum(out[task, k, p]['success'] for k in range(1, size+1)) for p in revisions},
          'swing shifts', dict(shifted), 'wait vs fit', dict(gained))
print('Differences', Counter(r['differences'] for r in records))
print('Control cycles', sum(r['browser_end'] for r in records))
with (here / 'results.csv').open('w', newline='') as f:
    writer = csv.DictWriter(f, records[0], lineterminator='\n')
    writer.writeheader()
    writer.writerows(records)
# Contact dynamics can vary between the archived host and browser.
# Keep every rounded difference, and fail on any changed decision, missing
# crossing or time. Check submillimeter residuals against the original loop.
assert all(r['differences'] in ('', 'rimMm') for r in records)
offsets = [abs(r['browser_rimMm'] - r['published_rimMm']) for r in records if r['differences']]
print('Largest rim difference (mm)', round(max(offsets, default=0), 3))
