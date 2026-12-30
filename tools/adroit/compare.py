"""Compare native and browser executions with the pinned Adroit result tables."""
import argparse
import csv
import json
from math import isfinite
from pathlib import Path

from pack import checked, TASKS

HERE = Path(__file__).resolve().parent
VERDICTS = ('first', 'success_steps', 'last', 'over25')
AUTHOR = {'relocate': 'relocate_final.csv', 'hammer': 'hammer_holdout.csv'}


def indexed(rows):
    result = {}
    for row in rows:
        key = row['task'].lower(), row['mode'], int(row['seed'])
        if key in result:
            raise ValueError(f'Duplicate trial {key}')
        result[key] = row
    return result


def read_table(path):
    with path.open(encoding='utf-8', newline='') as f:
        return indexed(csv.DictReader(f))


def number(value):
    x = float(value)
    if not isfinite(x):
        raise ValueError(f'Nonfinite number {x}')
    return x


def compare(checkout, native, browser):
    upstream = checked(checkout)
    with browser.open(encoding='utf-8') as f:
        actual = indexed(json.loads(line) for line in f)
    expected = {(task, mode, start + n) for task, (start, variants) in TASKS.items()
                for mode in variants for n in range(64)}
    if set(actual) != expected:
        raise ValueError('Expected all 320 distinct browser trials')
    report = []
    for task, (start, modes) in TASKS.items():
        study = read_table(upstream / AUTHOR[task])
        local = read_table(native / (task.title() + '.csv'))
        if set(study) != set(local) or set(study) != {k for k in expected if k[0] == task}:
            raise ValueError('Wrong seed or revision set for ' + task)
        ix = slice(-9, None) if task == 'relocate' else slice(-13, -1)
        n_obs = 39 if task == 'relocate' else 46
        n_lines = 19 if task == 'relocate' else 13
        covered = set()
        for mode in modes:
            block = []
            for seed in range(start, start + 64):
                key = task, mode, seed
                ref, run, web = study[key], local[key], actual[key]
                if web['physics'] != 1000 or web['fingers'] < 200:
                    raise ValueError(f'Incomplete control loop for {key}')
                covered.update(web['visited'])
                row = dict(task=task, mode=mode, seed=seed)
                sources = dict(author=ref, native=run, browser=web)
                for metric in VERDICTS:
                    values = {prefix + '_' + metric: int(record[metric]) for prefix, record in sources.items()}
                    if len(set(values.values())) != 1:
                        raise ValueError(f'{key} {values}')
                    row.update(values)
                for prefix, record in sources.items():
                    row[prefix + '_return'] = number(record['return'])
                row['max_return_error'] = max(abs(row[name + '_return'] - row['author_return'])
                                              for name in ('native', 'browser'))
                if row['max_return_error'] >= .001:
                    raise ValueError(f'Return discrepancy for {key}')
                for t in ('initial', 'final'):
                    if len(web[t]) != n_obs:
                        raise ValueError(f'Observation shape for {key}')
                    component = [list(map(number, record[t].split(','))) for record in (ref, run)]
                    component.append(list(map(number, web[t][ix])))
                    err = max(abs(x - y) for x, *values in zip(*component, strict=True) for y in values)
                    # Author CSV is rounded to seven decimals. Hammer includes Euler angles.
                    if err > (.00005 if task == 'hammer' and t == 'final' else 5.01e-8):
                        raise ValueError(f'{t} observation discrepancy for {key} ({err})')
                    row['max_' + t + '_error'] = err
                row['mj_steps'] = web['physics']
                row['finger_calls'] = web['fingers']
                block.append(row)
            report.extend(block)
            print(task, mode, 'reached', sum(r['browser_first'] > 0 for r in block),
                  'last', sum(r['browser_last'] for r in block), 'of', len(block),
                  'max return error', max(r['max_return_error'] for r in block),
                  'max final error', max(r['max_final_error'] for r in block))
        if covered != set(range(n_lines)):
            raise ValueError(f'Incomplete branch coverage for {task} {covered}')
    return report


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path)
    p.add_argument('native', type=Path, help='Directory with Relocate.csv and Hammer.csv')
    p.add_argument('browser', type=Path, help='JSONL output from browser.mjs')
    p.add_argument('--out', type=Path, default=HERE / 'results.csv')
    args = p.parse_args()
    rows = compare(args.checkout, args.native, args.browser)
    with args.out.open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
