"""Compare independently integrated trajectories, timing and matched-input commands."""
import argparse
import csv
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np


def key(row):
    return '{clip}-{condition}-{seed}'.format(**row)


def records(paths):
    result = {}
    for path in paths:
        for line in path.with_suffix('.jsonl').read_text().splitlines():
            row = json.loads(line)
            k = key(row)
            assert k not in result
            result[k] = path, row
    return result


def trace(path, row, native):
    if native:
        with np.load(path / (key(row)+'.npz')) as z:
            a = np.column_stack([z[k] for k in ('q', 'v', 'ctrl', 'torque')]).astype('<f8')
    else:
        raw = gzip.decompress((path / (key(row)+'.f64.gz')).read_bytes())
        a = np.frombuffer(raw, dtype='<f8').reshape(-1, 137)
    assert hashlib.sha256(a.tobytes()).hexdigest() == row['traceSHA256']
    assert np.isfinite(a).all() and a.shape == (row['steps'], 137)
    return a


def rms(x):
    return float(np.sqrt(np.mean(x*x)))


def compare(opts):
    native, browser = records(opts.native), records([opts.browser])
    samples = {r['trial']: r for r in map(json.loads, opts.packets.read_text().splitlines())} if opts.packets else {}
    if samples:
        assert samples.keys() == browser.keys()
    assert native.keys() == browser.keys()
    rows = []
    for trial in sorted(browser):
        d, n = native[trial]
        e, b = browser[trial]
        x, y = trace(d, n, True), trace(e, b, False)
        timed = b['clock'] == 'wall'
        assert timed == (n['clock'] == 'thread') == n['realtime']
        assert n['lag_ms'] == b['lag_ms']
        delta = x[:len(y)] - y[:len(x)]
        assert b['physics'] == b['steps']*4 and 1 <= b['steps'] <= b['planned']
        assert 1 <= n['steps'] <= n['planned'] and n['planned'] == b['planned'] == 500
        assert timed or b['decisions'] == b['steps']
        row = dict(clip=b['clip'], condition=b['condition'], seed=b['seed'], lag_ms=b['lag_ms'],
                   native_planned=n['planned'], browser_planned=b['planned'],
                   native_fail=n['fail'] or '', browser_fail=b['fail'] or '',
                   native_guards=n['guards'], browser_guards=b['guards'],
                   native_observer_guards=n['observer_guards'], browser_observer_guards=b['observer_guards'],
                   native_faults=n['faults'], browser_faults=b['faults'],
                   browser_dropped=b['counts'].get('E177',0)-b['counts'].get('E178',0),
                   browser_pushes=b['counts'].get('E185',0),
                   max_root_delta_mm=1000*np.linalg.norm(delta[:,:3],axis=1).max(),
                   endpoint_delta_mm=1000*np.linalg.norm(delta[-1,:3]),
                   native_done=int(n['done']), browser_done=int(b['done']), native_steps=n['steps'],
                   browser_steps=b['steps'], browser_calls=b['decisions'],
                   native_return=n['normalized_return'], browser_return=b['normalized_return'],
                   return_abs=abs(n['normalized_return'] - b['normalized_return']),
                   native_body_mm=1000*n['errors']['body_position_m'],
                   browser_body_mm=1000*b['errors']['body_position_m'],
                   root_rms_mm=1000*rms(delta[:, :3]), joint_rms_rad=rms(delta[:, 7:36]),
                   rate_rms_rad_s=rms(delta[:, 44:73]), ctrl_rms_rad=rms(delta[:, 75:104]),
                   torque_rms_Nm=rms(delta[:, 106:135]), first_ctrl_max_rad=float(np.max(np.abs(delta[0, 75:106]))))
        if samples:
            matched = samples[trial]
            assert matched['count'] == b['decisions']*29
            row.update(matched_n=matched['count'], matched_step=matched['step'], matched_joint=matched['joint'],
                       matched_faults=matched['faults'], matched_guards=matched['guards'])
            for k in ('first', 'p50', 'p99', 'maximum', 'rms'):
                row['matched_'+k+'_rad'] = matched[k]
        if timed:
            for side, record in [('native', n), ('browser', b)]:
                for k in ('p50', 'p99', 'max', 'misses'):
                    row[side+'_'+k+('_ms' if k != 'misses' else '')] = record['ms'][k]
        row.update(native_sha256=n['traceSHA256'], browser_sha256=b['traceSHA256'])
        rows.append(row)
    with opts.out.open('w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=rows[0], lineterminator='\n')
        w.writeheader()
        for row in rows:
            w.writerow({k: f'{v:.11g}' if isinstance(v, float) else v for k, v in row.items()})
    print(len(rows), 'paired runs, browser', sum(x['browser_steps'] for x in rows), 'steps')
    for k, v in rows[0].items():
        if not isinstance(v, float):
            continue
        group = [x[k] for x in rows]
        print(k, 'mean', np.mean(group), 'max', max(group))


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out', type=Path)
    p.add_argument('--native', type=Path, nargs='+', required=True)
    p.add_argument('--browser', type=Path, required=True)
    p.add_argument('--packets', type=Path)
    compare(p.parse_args())
