"""Compare two OpenCV builds on the games with stock score discrepancies.

Run without arguments to summarize the public data. Use --on and --off for two
outputs from openings.py. --write stores a complete panel after validation.
"""
import argparse
from collections import Counter, defaultdict
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FIELDS = ('game', 'input', 'noops', 'seed', 'score')
OUTPUT = ROOT / 'resize-panel.csv'


def key(row):
    return (row['game'], row['input'], int(row['noops']), int(row['seed']), int(row['score']))


def read(path, columns):
    values = {}
    with path.open() as f:
        for r in csv.DictReader(f):
            k = key(r)
            if k in values:
                raise ValueError(f'Duplicate start in {path}: {k}')
            v = [float(r[name]) for name in columns]
            if not all(x.is_integer() for x in v):
                raise ValueError(f'Nonintegral score in {path}: {k}')
            values[k] = tuple(map(int, v))
    return values


def measure(on=None, off=None, write=False):
    stock = read(ROOT / 'openings.csv', ['recomputed'])
    if len(stock) != 3472:
        raise ValueError('Incomplete stock baseline')
    # Select games once, then keep *every* start within each of those games.
    affected = {k[:2] for k, (value,) in stock.items() if value != k[-1]}
    keys = sorted(k for k in stock if k[:2] in affected)
    if (len(affected) != 11 or any(mode != 'NoFrameskip' for _, mode in affected)
            or len(keys) != 341):
        raise ValueError('Unexpected game selection')
    if on and off:
        a, b = (read(p, ['recomputed']) for p in (on, off))
        if a.keys() != set(keys) or b.keys() != set(keys):
            raise ValueError('Both runs must cover the same 341 starts with the published seeds and scores')
        results = {k: (*stock[k], *a[k], *b[k]) for k in keys}
    else:
        if on or off or write:
            raise ValueError('Specify both build outputs')
        results = read(OUTPUT, ['stock', 'on', 'off'])
        if results.keys() != set(keys):
            raise ValueError('The panel is missing starts or contains extra starts')
    games = defaultdict(list)
    for k in keys:
        game, _, delay, _, _ = k
        baseline, enabled, disabled = results[k]
        if (baseline,) != stock[k] or delay != len(games[game]) or delay > 30:
            raise ValueError(f'Incorrect stock score or delay: {k}')
        games[game].append([enabled, disabled])
    if write:
        with OUTPUT.open('w') as f:
            w = csv.writer(f, lineterminator='\n')
            w.writerow([*FIELDS, 'stock', 'on', 'off'])
            w.writerows([*k, *results[k]] for k in keys)
    return dict(games), results


def summarize(results):
    counts = defaultdict(Counter)
    columns = 'starts stock on off gained lost stock!=on on!=off'.split()
    for (game, _, _, _, target), (stock, on, off) in results.items():
        flags = [1, stock == target, on == target, off == target,
                 on != target == off, on == target != off, stock != on, on != off]
        for group in (game, 'Total'):
            counts[group].update(dict(zip(columns, flags)))
    print('game'.ljust(17), *columns)
    for game in sorted(counts):
        print(game.ljust(17), *(str(counts[game][k]).rjust(len(k)) for k in columns))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--on', type=Path)
    p.add_argument('--off', type=Path)
    p.add_argument('--write', action='store_true')
    args = p.parse_args()
    summarize(measure(args.on, args.off, args.write)[1])
