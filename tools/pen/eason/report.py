"""Summarize 100 independently planned releases against the published test rows."""

import argparse
import csv
import json
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('repo', type=Path)
parser.add_argument('out', type=Path)
parser.add_argument('runs', nargs='+', type=Path)
args = parser.parse_args()

with (args.repo / 'HL100' / 'trials100.csv').open() as f:
    original = {int(r['seed']): r for r in csv.DictReader(f)}
all_trials = {}
for source in args.runs:
    for trial in json.loads(source.read_bytes()):
        seed = trial['seed']
        assert seed not in all_trials
        all_trials[seed] = trial

assert set(all_trials) == set(original) == set(range(870000, 870100))
rows = []
for seed, published in original.items():
    trial = all_trials[seed]
    s = trial['stats']
    assert s['seconds'] == min(.54 * len(trial['choices']), 60) or abs(s['seconds'] - .54 * len(trial['choices'])) < 1e-9
    failures = [label for label, condition in (
        ('duration', s['seconds'] < 60),
        ('turns', s['effective'] < 10),
        ('last10', s['last10'] <= 1),
        ('clearance', s['min_mm'] <= 0),
        ('no_touch', not s['hand_contact_steps']),
        ('floor', s['floor_contact_steps']),
        ('warning', s['warnings']),
        ('replay', s['max_qpos_error'] >= 1e-7)
    ) if condition]
    assert s['pass'] == (not failures)
    row = dict(seed=seed, group=published['group'], published_pass=published['pass'],
               aligned_pass=s['pass'], failures='|'.join(failures), cycles=len(trial['choices']))
    row.update({k: round(v, 9) if isinstance(v, float) else v for k, v in s.items() if k != 'pass'})
    rows.append(row)
with args.out.open('w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
for group in ('local', 'wide', 'all'):
    keep = [r for r in rows if group == 'all' or r['group'] == group]
    print(group, len(keep), 'published', sum(r['published_pass'] == 'True' for r in keep),
          'aligned', sum(r['aligned_pass'] for r in keep),
          'reached 60 s', sum(r['seconds'] == 60 for r in keep))
