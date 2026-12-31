"""Replay the published controllers on Weng's unmodified CPU evaluator."""
import argparse
import csv
import gzip
import hashlib
import itertools
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory

import mujoco
import numpy as np

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[2] / 'docs/lab/pen/stages'
HASHES = {
    'eval.py': '9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205',
    'scene.npz': '04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc',
    '365b.py': '03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',
    '365b-thick.py': '856e02999b8ace66e52a9cb970f21fcc03d5f7cbc7e811b0c8d4696e3ff6c19e',
    'play.py': '7f73a8b588967b5da3cbb4e3af85c9fb9fcd01327742a7830cdc6281baec2f88',
    'spin.py': '46a7f12abf3d1ef44a794d8fb08db645093b0f4f1645723a1583a6da8efad7d4',
}
ORIGINAL = ('[-0.115, -0.015, 0.35], [-0.085, 0.015, 0.65]', '[-180.0, -10.0], [180.0, 10.0]')
SIDE = .015 * 1.5
WIDER = (f'[{-0.1 - SIDE}, {-SIDE}, 0.35], [{-0.1 + SIDE}, {SIDE}, 0.65]', '[-180.0, -15.0], [180.0, 15.0]')
BATCH = {
    'public': (845230, 128), 'new': (2000000, 1024),
    'wider': (2010000, 512), 'validation': (1845230, 1024)
}
NAMES = {'spin': 'spin.py', 'base': '365b.py', 'thick': '365b-thick.py',
         'hold': 'play.py', 'skip': 'skip.py'}


def checked(p):
    if hashlib.sha256(p.read_bytes()).hexdigest() != HASHES[p.name]:
        raise ValueError('Unexpected file ' + str(p))
    return p.resolve()


def widen(text, old=ORIGINAL):
    for a, b in zip(old, WIDER):
        assert text.count(a) == 1, a
        text = text.replace(a, b)
    return text


def cases():
    for batch in ('public', 'new', 'wider', 'validation'):
        first, count = BATCH[batch]
        for mm in ['16', '17.6'] if batch in {'public', 'new'} else ['16']:
            variants = [] if batch == 'validation' else ['spin', 'base']
            if mm == '17.6':
                variants.append('thick')
            elif batch in ('public', 'validation'):
                variants.extend(['hold', 'skip'])
            for seed in range(first, first + count):
                for variant in variants:
                    yield batch, mm, variant, seed


def release_file(normal, wider, m, d, friction):
    # Freeze the evaluator's noisy camera reading before the first action.
    # Keeping its float64 values avoids platform-dependent tanh and BLAS rounding.
    data = []
    m.dof_frictionloss[:22] = friction[0]
    for name, (start, count) in BATCH.items():
        drop = (wider if name == 'wider' else normal)['drop']
        for seed in range(start, start + count):
            e = drop(m, d, seed)
            data.append([*d.qpos[22:], *e])
    data = np.array(data, dtype='<f8')
    assert data.shape == (2688, 13)
    payload = data.tobytes()
    DATA.mkdir(exist_ok=True, parents=True)
    (DATA / 'starts.bin').write_bytes(gzip.compress(payload, mtime=0))
    print(hashlib.sha256(payload).hexdigest())


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('baseline', type=Path)
    ap.add_argument('josephi', type=Path)
    ap.add_argument('gerald', type=Path)
    ap.add_argument('--out', type=Path, default=Path('native.csv'))
    ap.add_argument('--starts', action='store_true')
    ap.add_argument('--variants', nargs='+', choices=NAMES, default=list(NAMES))
    ap.add_argument('--batches', nargs='+', choices=BATCH, default=list(BATCH))
    ap.add_argument('--shard', default='0/1')
    ap.add_argument('--limit', type=int)
    a = ap.parse_args()
    paths = {n: checked((a.josephi if n == 'spin.py' else a.gerald if n == 'play.py' else a.baseline) / n) for n in HASHES}
    part, total = map(int, a.shard.split('/'))
    assert 0 <= part < total
    jobs = (r for r in cases() if r[0] in a.batches and r[2] in a.variants)
    jobs = itertools.islice(itertools.islice(jobs, part, None, total), a.limit)
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        alt = folder / 'eval.py'
        alt.write_text(widen(paths['eval.py'].read_text()))
        normal, wider = (run_path(str(p)) for p in (paths['eval.py'], alt))
        # Timing ablation. The original 56 controls stay in their original order.
        paths['skip.py'] = folder / 'skip.py'
        paths['skip.py'].write_bytes(paths['play.py'].read_bytes() +
            b'\noriginal=play\ndef play(e):return [],original(e)[1]\n')
        with np.load(paths['scene.npz']) as scene:
            models = {d: mujoco.MjModel.from_binary_path('hand.mjb', {'hand.mjb': scene[k].tobytes()})
                      for d, k in [('16', 'mjb'), ('17.6', 'mjb_thick')]}
            friction = scene['static'], scene['dynamic'], scene['speed'].item()
        states = {d: mujoco.MjData(m) for d, m in models.items()}
        if a.starts:
            release_file(normal, wider, models['16'], states['16'], friction)
        existing = set()
        if a.out.exists():
            with a.out.open() as f:
                for r in csv.DictReader(f):
                    existing.add((r['batch'], r['mm'], r['variant'], int(r['seed'])))
        with a.out.open('a', buffering=1) as out:
            w = csv.writer(out, lineterminator='\n')
            if not existing:
                w.writerow(['batch', 'mm', 'variant', 'seed', 'intro', 'loop', 'targets', 'turns', 'pass'])
            for batch, mm, variant, seed in jobs:
                if (batch, mm, variant, seed) in existing:
                    continue
                evalu = wider if batch == 'wider' else normal
                m, d, program = models[mm], states[mm], paths[NAMES[variant]]
                m.dof_frictionloss[:22] = friction[0]
                eye = evalu['drop'](m, d, seed)
                intro, loop = run_path(str(program))['play'](eye)
                raw = np.asarray([*intro, *loop], dtype='<f8').tobytes()
                ok, turns = evalu['evaluate'](m, d, friction, program, seed, None)
                w.writerow([batch, mm, variant, seed, len(intro), len(loop),
                            hashlib.sha256(raw).hexdigest(), f'{turns:.9f}', int(ok)])


if __name__ == '__main__':
    main()
