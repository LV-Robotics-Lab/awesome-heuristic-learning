"""Compare author, native and browser trial records without conflating first and final hits."""
import argparse
import csv
import json
import math
from pathlib import Path
from statistics import median
from refs import TASKS, verify, reference

HERE = Path(__file__).resolve().parent
FLAGS = ('first', 'final', 'ever', 'hit_steps', 'reward')
REPORTED = {('slide', 1, 60424), ('slide', 8, 60138)}


def read(path, expected):
    with path.open(encoding='utf-8') as f:
        rows = [json.loads(line) for line in f]
    index = {(q['task'], q['version'], q['seed']): q for q in rows}
    if len(index) != len(rows) or set(index) != set(expected):
        raise ValueError('Expected 1,664 individual trials in ' + str(path))
    return index


def validate(row, browser=False):
    count = row['hit_steps']
    if (row['steps'] != 50 or row['ever'] != int(count > 0) or row['reward'] != count - 50
            or row['final'] != int(row['distance'] < .05) or not math.isfinite(row['distance'])
            or not (row['first'] == -1 if not count else 1 <= row['first'] <= 51-count)):
        raise ValueError(f'Invalid result for {row["task"]} {row["seed"]}')
    for k in ('initial', 'observation', 'goal'):
        if len(row[k]) != (3 if k == 'goal' else 25) or not all(map(math.isfinite, row[k])):
            raise ValueError('Invalid observation')
    if abs(math.dist(row['goal'], row['observation'][3:6])-row['distance']) > 1e-12:
        raise ValueError('Final position mismatch')
    if browser and (row['physics'] != 1000 or row['decisions'] != 50):
        raise ValueError('Invalid number of decisions or physics calls')


def max_abs(a, b):
    return max(abs(x-y) for x, y in zip(a, b, strict=True))


def compare(checkout, native, browser, out, strict):
    authors = reference(verify(checkout))
    local = read(native, authors)
    web = read(browser, authors)
    results = []
    mismatch = set()
    for task, (_, _, seed, count, versions) in TASKS.items():
        for version in versions:
            block = []
            for n in range(seed, seed+count):
                key = task, version, n
                ref, nat, actual = authors[key], local[key], web[key]
                validate(nat)
                validate(actual, browser=True)
                row = dict(task=task, version=version, seed=n)
                for k in FLAGS:
                    original = int(float(ref[k] or '-1'))
                    if original != nat[k]:
                        raise ValueError(f'Native {key} {k} differs')
                    row['author_'+k] = original
                    row['native_'+k] = nat[k]
                    row['browser_'+k] = int(actual[k])
                row['author_distance_m'] = float(ref['distance'])
                row['native_distance_m'] = nat['distance']
                row['browser_distance_m'] = actual['distance']
                row['distance_error_mm'] = abs(row['author_distance_m'] - actual['distance']) * 1000
                row['initial_error'] = max_abs(nat['initial'], actual['initial'])
                row['goal_error_m'] = max_abs(nat['goal'], actual['goal'])
                row['final_object_error_m'] = math.dist(nat['observation'][3:6], actual['observation'][3:6])
                row['same_phase_sequence'] = int(nat['phases'] == actual['phases'])
                row['tap'] = int(any(phase == 'tap' for n, phase in actual['phases']))
                row['browser_decisions'] = actual['decisions']
                row['mj_steps'] = actual['physics']
                row['goto_calls'] = actual['gotoCalls']
                row['step_calls'] = actual['stepsCalled']
                if row['initial_error'] > 1e-12 or row['goal_error_m'] > 1e-12:
                    raise ValueError(f'Different start at {key}')
                if row['author_distance_m'] != nat['distance'] and strict:
                    raise ValueError(f'Native distance changed at {key}')
                if nat['final'] != actual['final']:
                    mismatch.add(key)
                block.append(row)
            results.extend(block)
            first = [r['browser_first'] for r in block if r['browser_ever']]
            print(task, version, 'author / browser final',
                  sum(r['author_final'] for r in block), sum(r['browser_final'] for r in block),
                  'median first', median(first), 'max distance error (mm)',
                  round(max(r['distance_error_mm'] for r in block), 6))
    with out.open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(results[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(results)
    print('Final verdict mismatches', sorted(mismatch))
    print('Mismatches by metric', {k: sum(r['author_'+k] != r['browser_'+k] for r in results)
                                    for k in FLAGS})
    print('Matched phase sequences', sum(r['same_phase_sequence'] for r in results))
    taps = [r for r in results if r['tap']]
    print('Trials with a tap', len(taps), 'successful', sum(r['browser_final'] for r in taps))
    if strict:
        differences = {k: sum(r['author_'+k] != r['browser_'+k] for r in results) for k in FLAGS}
        expected = dict(first=32, final=2, ever=1, hit_steps=37, reward=37)
        if differences != expected or sum(r['browser_final'] for r in taps) != 44:
            raise ValueError('Browser metrics differ from the reference run')
    if strict and (mismatch != REPORTED or len(taps) != 52 or not all(r['same_phase_sequence'] for r in results)):
        raise ValueError('This run differs from the reference browser build')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path)
    p.add_argument('native', type=Path)
    p.add_argument('browser', type=Path)
    p.add_argument('--out', type=Path, default=HERE / 'results.csv')
    p.add_argument('--strict', action='store_true', help='Require the published environment comparison')
    compare(**vars(p.parse_args()))
