"""Print the paired table and any discrepancies in start states or reward code."""
import csv
from pathlib import Path
import statistics
import sys

rows = {}
with open(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).with_name('paired.csv'), newline='') as stream:
    for row in csv.DictReader(stream):
        key = (row['task'], int(row['seed']), int(row['round']))
        assert key not in rows, key
        rows[key] = row

assert len(rows) == 768
for task in dict.fromkeys(k[0] for k in rows):
    pairs = [[rows[task, seed, r] for r in (1, 5)] for seed in range(64)]
    assert all(a['start_sha256'] == b['start_sha256'] for a, b in pairs)
    delta = max(float(r['max_step_delta']) for pair in pairs for r in pair)
    assert delta < 1e-12, (task, delta)
    scores = [[float(r['score']) for r in pair] for pair in pairs]
    means = [statistics.mean(col) for col in zip(*scores)]
    wins = sum(b > a for a, b in scores)
    print(f'{task:26s} {means[0]:9.3f} {means[1]:9.3f} {wins:3d}/64   {delta:.3g}')
