#!/usr/bin/env python3
"""Summarize native-versus-browser probes for the same 256 Pace runs."""
import argparse
from collections import Counter
import csv
from itertools import product
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / 'docs' / 'lab' / 'pace'
LANES = 'stairs stones gaps blocks ramp plates obstacles waves'.split()
MODES = 'calm push noise stress'.split()
SEEDS = [5, 0, 17, 24]
VARIANTS = ['pace24', 'pace17']
INPUTS = ['centres', 'target', 'kp', 'kd', 'ff', 'log']
CLOSED = ['qpos', 'qvel', 'ctrl', 'obs', 'centres', 'patches', 'order', 'log']
DRIFT = ['firstPose', 'firstCtrl', 'cm', 'dm', 'peak', 'peakAt']


def read(path):
    return json.loads(path.read_text())


def sample(row):
    record = dict(id=row['id'], **row['input'])
    for name, field in [('native', 'output'), ('browser', 'chrome')]:
        for key in ('result', 'updates', 'seconds', 'distance'):
            record[name + '_' + key] = row[field][key]
    for source, names in [('same', INPUTS), ('closed', CLOSED)]:
        data = row[source]
        record[source + '_first_over'] = data['first']
        record[source + '_updates_over'] = data['total']
        for key in names:
            if not math.isfinite(data['max'][key]):
                raise ValueError('Non-finite error ' + row['id'] + ' ' + key)
            record[source + '_max_' + key] = format(data['max'][key], '.11g')
            record[source + '_over_' + key] = data['over'].get(key, 0)
    for key in ('over', 'native', 'browser', 'neither', 'peak'):
        record['log56_' + key] = row['same']['retention'][key]
    for key in DRIFT:
        value = row['drift'][key]
        record['drift_' + key] = format(value, '.11g') if key == 'peak' else value
    for key in ('calls', 'ticks', 'rays', 'push', 'sha256'):
        record[key] = row[key]
    return record


def summary(rows):
    def matches(key):
        return sum(r['output'][key] == r['chrome'][key] for r in rows)
    def off(field):
        return [r['id'] for r in rows if r[field]['result'] != 'crossed line']
    def maximum(field, names):
        return {k: max(r[field]['max'][k] for r in rows) for k in names}
    def counts(field, names):
        return {k: sum(r[field]['over'].get(k, 0) for r in rows) for k in names}
    diag = {}
    for i in range(64):
        total = sum(r['same']['large'][i] for r in rows)
        if total:
            diag[i] = dict(updates=total, peak=max(r['same']['diag'][i] for r in rows))
    return {
        'count': len(rows),
        'native': dict(updates=sum(r['output']['updates'] for r in rows), other=off('output'),
                       results=Counter(r['output']['result'] for r in rows)),
        'browser': dict(updates=sum(r['chrome']['updates'] for r in rows), other=off('chrome'),
                        results=Counter(r['chrome']['result'] for r in rows),
                        physics_ticks=sum(r['ticks'] for r in rows),
                        bridge_calls=sum(r['calls'] for r in rows),
                        ground_rays=sum(r['rays'] for r in rows),
                        shoves=sum(r['push'] for r in rows)),
        'same_input': dict(checked_order_values=sum(r['output']['updates'] * 116 for r in rows),
                           maximum=maximum('same', INPUTS), over=counts('same', INPUTS),
                           debug_entries_over=diag,
                           log56_equal_previous={
                               name: sum(r['same']['retention'][name] for r in rows)
                               for name in ('native', 'browser', 'neither')
                           },
                           log56_peak_smaller_abs=max(r['same']['retention']['peak'] for r in rows)),
        'closed_loop': dict(common_updates=sum(min(r['output']['updates'], r['chrome']['updates']) for r in rows),
                            same_result=matches('result'), same_end_time=matches('updates'),
                            different=[r['id'] for r in rows if r['output']['result'] != r['chrome']['result']],
                            maximum=maximum('closed', CLOSED), over=counts('closed', CLOSED),
                            base_over_1cm=sum(r['drift']['cm'] is not None for r in rows),
                            base_over_10cm=sum(r['drift']['dm'] is not None for r in rows)),
    }


def report(src, out):
    trials = read(src / 'trials.json')
    jobs = list(product(SEEDS, MODES, LANES, VARIANTS))
    if len(trials) != len(jobs):
        raise ValueError('Incomplete native runs')
    if read(src / 'streams.json') != read(LAB / 'streams.json'):
        raise ValueError('NumPy seed state mismatch')
    rows = []
    for i, (seed, mode, lane, controller) in enumerate(jobs):
        key = f'{i:03d}'
        row = read(src / (key + '.browser.json'))
        expected = dict(seed=seed, mode=mode, lane=lane, controller=controller)
        if row['id'] != key or row['input'] != expected or not all(
                {name: row[field][name] for name in expected} == expected for field in ['output', 'chrome']):
            raise ValueError('Mismatched configuration ' + key)
        if any(row[k] != value for k, value in trials[i].items()):
            raise ValueError('Result from different native run ' + key)
        if row['ticks'] != 10 * row['chrome']['updates'] - 1 or not row['calls'] or not row['rays']:
            raise ValueError('Unexpected browser schedule ' + key)
        rows.append(row)
    out.mkdir(parents=True, exist_ok=True)
    with (out / 'trials.csv').open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(sample(rows[0])), lineterminator='\n')
        writer.writeheader()
        writer.writerows(map(sample, rows))
    data = dict(runtime=read(src / 'browser.json'), noise_sha256=read(src / 'noise.json'),
                epsilon=1e-6, all=summary(rows))
    for name in VARIANTS:
        data[name] = summary([row for row in rows if row['input']['controller'] == name])
    (out / 'summary.json').write_text(json.dumps(data, indent=2, allow_nan=False) + '\n')
    print(json.dumps(data['all'], indent=2))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('work', type=Path)
    p.add_argument('output', type=Path)
    args = p.parse_args()
    report(args.work, args.output)
