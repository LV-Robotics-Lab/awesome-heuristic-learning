"""Test the original CPython policy against each fresh browser image stream."""
import csv
import gzip
import hashlib
import json
from pathlib import Path
import sys
import os
import functools
from collections import Counter
import numpy as np
import cv2
from native import root, Worker, paths

out = Path(sys.argv[2])
cv2.setNumThreads(1)
assert cv2.__version__ == '5.1.0' and np.__version__ == '2.6.0'


def read(name):
    data = (out / (name + '.jsonl')).read_text()
    return [json.loads(line) for line in data.splitlines()]


def identical_observations(run, path):
    raw = gzip.decompress(path.read_bytes())
    assert hashlib.sha256(raw).hexdigest() == run['rgb_sha256']
    photos = np.frombuffer(raw, np.uint8).reshape(-1, 768, 1040, 3)
    it = iter(photos)
    target = np.asarray(run['actions'])[:, 1:]
    order, commands = [], []

    def see():
        order.append('S')
        return next(it)

    def move(*args):
        order.append('M')
        commands.append(args)

    with Worker(root / paths[run['options']['revision']], in_process=True) as policy:
        record = policy.play(see, move)
    assert record['policy_sha256'] == run['policy_sha256']
    assert record['rgb_sha256'] == run['rgb_sha256']
    assert ''.join(order) == run['order'] and next(it, None) is None
    assert target.shape == (len(commands), 8)
    delta = np.abs(target - np.array(commands))
    same = record['action_sha256'] == run['action_sha256']
    assert np.isfinite(delta).all() and delta[:, 0].max() == 0
    linear = 1000 * delta[:, [1, 2, 3, 5]].max()
    angle = delta[:, [4, 7]].max()
    seconds = delta[:, 6].max()
    return same, int((delta == 0).sum()), float(delta.max()), linear, angle, seconds


@functools.lru_cache(maxsize=1)
def published(task, shifted):
    name = task + ('-ood' if shifted else '-standard')
    archive = root / 'evidence' / 'primary' / (name+'.jsonl.gz')
    records = {}
    with gzip.open(archive) as stream:
        for i, line in enumerate(stream):
            row = json.loads(line)
            records[row['seed']] = (i + 1, row['policy_sha256'], row['ok'])
    assert len(records) == 5000
    return records


def cell(native, run, fixture, index):
    opts, r = run['options'], run['result']
    task, shift, seed = opts['task'], bool(opts['shift']), int(opts['layout'])
    assert (task, shift, seed, opts['revision']) == tuple(native[k] for k in ('task','shifted','seed','revision'))
    assert native['policy_sha256'] == run['policy_sha256']
    assert r['error'] is None and native['error'] is None
    published_trial = published_ok = ''
    if seed != 1:
        published_trial, policy_hash, ok = published(task, shift)[seed]
        assert policy_hash == native['policy_sha256']
        published_ok = int(ok)
    same, exact, peak, mm, radians, seconds = identical_observations(run, out / 'views' / (fixture+'-'+str(index)+'.rgb.gz'))
    return dict(
        task=task, shifted=int(shift), seed=seed, revision=opts['revision'], camera=r['camera_backend'],
        published_trial=published_trial, published_ok=published_ok,
        native_ok=int(native['ok']), browser_ok=int(r['ok']),
        native_views=native['views'], browser_views=r['views'],
        native_moves=native['moves'], browser_moves=r['moves'],
        native_seconds=native['seconds'], browser_seconds=round(r['seconds'], 4),
        native_mm=native['penetration_mm'], browser_mm=round(r['penetration_mm'], 4),
        guards=run['guards'], observations=run['ticks'], pushes=len(run['pulses']),
        steps=run['checks']['steps'], tests=run['checks']['tests'],
        direct_match=1 if run.get('compare', True) else '', same_rgb_action_hash=int(same), same_rgb_exact=exact,
        same_rgb_fields=r['moves']*8, same_rgb_max_abs=f'{peak:.9g}',
        same_rgb_mm=f'{mm:.9g}', same_rgb_rad=f'{radians:.9g}', same_rgb_seconds=f'{seconds:.9g}',
        browser_action_sha256=run['action_sha256'], browser_rgb_sha256=run['rgb_sha256'],
        native_action_sha256=native['action_sha256'], native_rgb_sha256=native['rgb_sha256'])


def summarize(rows):
    for camera in sorted({row['camera'] for row in rows}):
        group = [r for r in rows if r['camera'] == camera]
        for name, subset in [('all',group), ('published',[r for r in group if r['published_trial']]),
                             ('release',[r for r in group if r['revision'] == 'release'])]:
            print(camera, name, len(subset), Counter((r['native_ok'],r['browser_ok']) for r in subset),
                  {k:sum(r[k] for r in subset) for k in ('native_views','browser_views','native_moves',
                   'browser_moves','same_rgb_action_hash','same_rgb_exact','same_rgb_fields','guards','steps')},
                  'max field',max(float(r['same_rgb_max_abs']) for r in subset))
        for row in group:
            if row['native_ok'] != row['browser_ok'] or float(row['same_rgb_max_abs']) > 1e-6:
                print('review',row['task'],row['shifted'],row['seed'],row['revision'],
                      row['native_ok'],row['browser_ok'],row['same_rgb_max_abs'])


if __name__ == '__main__':
    native = read('native')
    sample = os.environ.get('SAMPLE') == '1'
    assert len(native) == (500 if sample else 33)
    rows = []
    for fixture in (['auto'] if sample else ['auto','software']):
        for i, (original, trial) in enumerate(zip(native, read(fixture), strict=True)):
            rows.append(cell(original, trial, fixture, i))
    summarize(rows)
    with (out/('sample.csv' if sample else 'results.csv')).open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=rows[0].keys(), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
