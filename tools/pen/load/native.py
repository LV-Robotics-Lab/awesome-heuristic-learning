"""Run both released pen schedules on every paired start using MuJoCo 3.15.0.

Only the two pinned upstream programs and controlled inputs are accepted. See README.md.
"""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from runpy import run_path
import csv
import sys

import mujoco as mj
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from prepare import PROGRAM, SCENE, release

MASSES = (17.5, 35., 70.)
ANALYSIS = '13322a812abd3f6b17a4ea1a6dc44b13375bb2838af6c4fd2e51585fef5dc189'
SELECTOR = 'f1c0480d4e1bfb2651d36d89e45e0508edf39f40c1570a52bef304e1215bae02'
EVALUATOR = '9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205'
OUT = HERE.parents[2] / 'docs' / 'lab' / 'pen' / 'load'


def inputs():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('unitree', type=Path)
    parser.add_argument('experiment', type=Path, help='extensions/pen_load')
    args = parser.parse_args()
    p, s = args.unitree, args.experiment
    for f, expected in ((p/'scene.npz', SCENE), (p/'365b.py', PROGRAM), (p/'eval.py', EVALUATOR),
                        (s/'smooth.py', SELECTOR), (s/'measurements.csv', ANALYSIS)):
        if sha256(f.read_bytes()).hexdigest() != expected:
            raise ValueError(f'Check upstream version of {f}')
    if mj.__version__ != '3.15.0' or np.__version__ != '2.2.6':
        raise RuntimeError('Run with mujoco==3.15.0 numpy==2.2.6')
    with np.load(p/'scene.npz', allow_pickle=False) as ar:
        pack = {k: ar[k] for k in ['mjb', 'static', 'dynamic', 'speed']}
    with (s/'measurements.csv').open() as fp:
        rows = list(csv.DictReader(fp))
    assert len(rows) == 384
    for i, row in enumerate(rows):
        assert int(row['seed']) == 23660000 + i//6
        assert float(row['grams']) == MASSES[(i//2) % 3]
        assert int(row['blend']) == i % 2
        assert row['median'] == rows[i ^ 1]['median']
    return rows, pack, run_path(str(p/'eval.py')), run_path(str(p/'365b.py'))['play'], run_path(str(s/'smooth.py')), s


def model(pack, grams):
    m = mj.MjModel.from_binary_path('hand.mjb', {'hand.mjb': pack['mjb'].tobytes()})
    assert m.ngeom == 49 and m.geom_bodyid[-1] == m.nbody-1 and np.isclose(m.body_mass[-1], .035)
    m.body_mass[-1] *= grams/35
    m.body_inertia[-1] *= grams/35
    d = mj.MjData(m)
    mj.mj_setConst(m, d)
    return m, d


def run(m, d, pack, evaluate, seed, schedule):
    static = pack['static']
    dynamic = pack['dynamic']
    speed = pack['speed'].item()
    span = static - dynamic
    m.dof_frictionloss[:22] = static
    eye = evaluate['drop'](m, d, seed)
    targets = schedule(eye)
    assert targets.shape == (3000, 22)
    r, half = m.geom_size[48, :2]
    touch = 0
    at = np.empty((12001, 7))
    at[0] = d.qpos[22:]
    for i in range(12000):
        if i % 4 == 0:
            d.ctrl[::2] = targets[i//4]
        m.dof_frictionloss[:22] = dynamic + span*np.exp(-((d.qvel[:22]/speed)**2))
        mj.mj_step(m, d)
        if d.warning.number.any():
            raise RuntimeError(f'Simulation warning at step {i+1} on seed {seed}')
        if not touch:
            c = d.contact
            hand = (m.geom_bodyid[c.geom] != 0).all(axis=1)
            if (hand & (c.geom == 48).any(axis=1) & (c.dist <= 0)).any():
                touch = i+1
        at[i+1] = d.qpos[22:]
    x, y, z = evaluate['axis'](at[:, 3:]).T
    bottom = at[:, 2] - r*np.sqrt(np.maximum(0, 1-z*z)) - half*abs(z)
    hits = np.flatnonzero(bottom <= 0)
    end = int(hits[0]) if len(hits) else len(at)
    ground = end if len(hits) else 0
    line = x[:end] + 1j*y[:end]
    net = float((line[:-1].conj() * line[1:]).imag.sum()/(2*np.pi))
    return (sha256(np.asarray(eye, '<f8').tobytes()).hexdigest()[:16],
            sha256(targets.astype('<f8').tobytes()).hexdigest(),
            touch, ground, net, int(touch > 0 and not ground and abs(net) >= 10))


def main():
    rows, pack, evaluate, play, smooth, _ = inputs()
    models = {g: model(pack, g) for g in MASSES}
    writer = csv.writer(sys.stdout, lineterminator='\n')
    writer.writerow(['seed', 'grams', 'blend', 'choice', 'published_eye', 'eye', 'commands_sha256', 'touch', 'ground',
                     'turns', 'passed', 'published_touch', 'published_ground', 'published_turns', 'published_passed'])
    for row in rows:
        seed, g = int(row['seed']), float(row['grams'])
        blend = int(row['blend'])
        choice = smooth['choose'](float(row['median']))

        def schedule(eye):
            intro, cycle = play(eye)
            assert not intro and len(cycle) == 48
            # The two counterfactuals force the original schedule to take each branch.
            return smooth['schedule'](cycle, 0. if blend else 1.)

        values = run(*models[g], pack, evaluate, seed, schedule)
        writer.writerow([seed, g, blend, choice, row['eye'], *values, round(float(row['touched'] or 0)*200),
                         round(float(row['ground'] or 0)*200), row['turns'], row['full']])
        sys.stdout.flush()


if __name__ == '__main__':
    main()
