"""Cross the two 995 B command tapes and the two physics engines on every disputed trial."""
import argparse
import csv
import gzip
import json
import subprocess
from hashlib import sha256
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory

import mujoco
import numpy as np

from native import HERE, checked


def browser_tapes(binary, seeds):
    out = {}
    with gzip.open(binary, 'rb') as f:
        while header := f.readline():
            batch, grip, seed, intro, loop, *_ = header.decode().strip().split(',')
            n = (int(intro) + int(loop)) * 22 * 8
            data = f.read(n)
            assert len(data) == n
            if batch == 'new' and grip == 'catch995' and int(seed) in seeds:
                assert int(intro) == int(loop) == 48
                out[int(seed)] = data
    assert set(out) == seeds
    return out


def run(a):
    with (a.results / 'trials.csv').open() as f:
        disputed = [r for r in csv.DictReader(f) if r['native_pass'] != r['chrome_pass']]
    assert disputed and all(r['variant'] == 'spin' and r['batch'] == 'new' for r in disputed)
    seeds = {int(r['seed']) for r in disputed}
    tapes = browser_tapes(a.binary, seeds)
    evalu = run_path(str(checked(a.baseline / 'eval.py')))
    policy = run_path(str(checked(a.josephi / 'spin.py')))['play']
    with np.load(checked(a.baseline / 'scene.npz')) as scene:
        models = {d: mujoco.MjModel.from_binary_path('hand.mjb', {'hand.mjb': scene[k].tobytes()})
                  for d, k in [('16', 'mjb'), ('17.6', 'mjb_thick')]}
        friction = scene['static'], scene['dynamic'], scene['speed'].item()
    jobs, rows = [], []
    with TemporaryDirectory() as td:
        fixed = Path(td) / 'frozen.py'
        for r in disputed:
            seed, mm = int(r['seed']), r['mm']
            m = models[mm]
            d = mujoco.MjData(m)
            m.dof_frictionloss[:22] = friction[0]
            intro, loop = policy(evalu['drop'](m, d, seed))
            x = np.asarray([*intro, *loop], dtype='<f8')
            y = np.frombuffer(tapes[seed], dtype='<f8').reshape(x.shape)
            assert x.shape == (96, 22) and (x != y).sum() == int(r['targets_changed'])
            assert float(abs(x - y).max()) == float(r['max_target_delta_rad'])
            jobs.append(dict(seed=seed, mm=mm, tape=x.tolist(), web=sha256(y.tobytes()).hexdigest(),
                             native=sha256(x.tobytes()).hexdigest()))
            # Preserve all binary digits. Evaluate still performs its normal seeded release.
            fixed.write_text(f'def play(e):return {y[:48].tolist()!r},{y[48:].tolist()!r}\n')
            m.dof_frictionloss[:22] = friction[0]
            ok, turns = evalu['evaluate'](m, d, friction, fixed, seed, None)
            rows.append([mm, seed, r['native_pass'], r['chrome_pass'], int(ok),
                         r['native_turns'], r['chrome_turns'], f'{turns:.9f}'])
    reply = subprocess.run(['node', str(HERE / 'swap.mjs'), a.url], input=json.dumps(jobs),
                           text=True, stdout=subprocess.PIPE, check=True)
    crossed = {(v['mm'], v['seed']): v for v in json.loads(reply.stdout)}
    assert len(crossed) == len(rows)
    with (a.results / 'swap.csv').open('w') as dest:
        w = csv.writer(dest, lineterminator='\n')
        w.writerow('mm seed native chrome native_with_chrome chrome_with_native native_turns chrome_turns '
                   'native_with_chrome_turns chrome_with_native_turns'.split())
        for row in rows:
            v = crossed[tuple(row[:2])]
            w.writerow([*row[:5], v['passed'], *row[5:], f"{v['turns']:.9f}"])


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    for field in ['baseline', 'josephi', 'binary', 'results']:
        ap.add_argument(field, type=Path)
    ap.add_argument('url')
    run(ap.parse_args())
