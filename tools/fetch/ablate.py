"""Compare a local tap-disabled version of Slide 8 with the 52 single-shot records."""
import argparse
import csv
import json
from pathlib import Path

import gymnasium as gym
import gymnasium_robotics
from compare import FLAGS, max_abs, validate
from native import run
from refs import reference, verify

HERE = Path(__file__).resolve().parent
GATE = '            self.ver >= 5\n'


def check(checkout, browser, main_panel, out):
    src = verify(checkout)
    reference(src)
    text = (src / 'arm.py').read_text()
    if text.count(GATE) != 1 or text.splitlines(keepends=True)[192] != GATE:
        raise ValueError('Tap gate changed')
    edited = text.replace(GATE, '            False # local\n')
    scope = {}
    exec(compile(edited, 'single.py', 'exec'), scope)
    with (src / 'single.csv').open(newline='') as f:
        authors = {int(r['seed']): r for r in csv.DictReader(f)}
    with main_panel.open(newline='') as f:
        paired = {int(r['seed']): r for r in csv.DictReader(f) if r['tap'] == '1'}
    with browser.open(encoding='utf-8') as f:
        rows = [json.loads(line) for line in f]
    web = {r['seed']: r for r in rows}
    if len(rows) != 52 or set(authors) != set(web) or set(authors) != set(paired):
        raise ValueError('The 52 seeds must also match the main tap branch')
    outputs = []
    gym.register_envs(gymnasium_robotics)
    env = gym.make('FetchSlide-v4')
    try:
        for seed, record in sorted(authors.items()):
            native = run(env, scope['Controller']('slide', 8), seed, record)
            actual = web[seed]
            validate(native)
            validate(actual, browser=True)
            if actual['version'] != 'single' or actual['task'] != 'slide':
                raise ValueError('Expected the local single-strike ablation')
            if max_abs(native['initial'], actual['initial']) > 1e-12 or native['goal'] != actual['goal']:
                raise ValueError('Mismatched start')
            for r in (actual, native):
                if any(phase in ('tap', 'reset') for _, phase in r['phases']):
                    raise ValueError('Tap branch still in use')
            if paired[seed]['version'] != '8' or paired[seed]['task'] != 'slide':
                raise ValueError('Expected a version 8 comparison')
            result = dict(task='slide', version='single', seed=seed)
            for k in FLAGS:
                orig = int(float(record[k] or -1))
                if orig != native[k]:
                    raise ValueError(f'Local ablation differs from single.csv at seed {seed} for {k}')
                result['author_'+k] = orig
                result['native_'+k] = native[k]
                result['browser_'+k] = actual[k]
            if native['distance'] != float(record['distance']):
                raise ValueError(f'Local ablation distance differs at seed {seed}')
            result.update(author_distance_m=float(record['distance']), native_distance_m=native['distance'],
                          browser_distance_m=actual['distance'], author_v8_final=int(record['paired_final']),
                          browser_v8_final=int(paired[seed]['browser_final']),
                          author_v8_distance_m=float(record['paired_distance']),
                          browser_v8_distance_m=float(paired[seed]['browser_distance_m']),
                          same_phase_sequence=int(actual['phases'] == [list(q) for q in native['phases']]))
            outputs.append(result)
    finally:
        env.close()
    with out.open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, list(outputs[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(outputs)
    for col in ('author_final', 'native_final', 'browser_final', 'author_v8_final', 'browser_v8_final'):
        print(col, sum(r[col] for r in outputs))
    print('Single-strike final differences', [r['seed'] for r in outputs if r['browser_final'] != r['native_final']])
    print('Matched phase sequences', sum(r['same_phase_sequence'] for r in outputs))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('browser', type=Path)
    parser.add_argument('--main-panel', type=Path, default=HERE / 'results.csv')
    parser.add_argument('--out', type=Path, default=HERE / 'single-results.csv')
    check(**vars(parser.parse_args()))
