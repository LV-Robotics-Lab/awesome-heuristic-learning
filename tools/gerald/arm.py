"""Gerald's arm-colour challenge. Generate initial states and run native paired tests."""
import argparse
import ast
import csv
import json
from pathlib import Path
import sys
import zlib

import mujoco
import numpy as np

from material import checked, environment, sha, unpack
from pack import OUT, SKIP, ORDER, Visuals, placement, save, encode

PIN = '21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c'
MASKED = ('ce2e8cc9e4225e60e306e78bd40282f64a3b69e908156361d2a971b1c5a38443',
          'f155632aa4f43c2181fee4213a69c68dba07e3df0ae23f5318dffd86c299276b')
PLANS = {'first': '8676863a37ccb767af7527faf8d577cf46c251537335f2688c308a75b4be1e50',
         'final': '6a328e2bf17381642d2f697c27769cc36a4e76c063d644b562ff16b9dea59023'}
PAINT = {'white': '.95 .95 .95', 'red': '.80 .10 .10', 'yellow': '.90 .75 .10',
         'green': '.10 .60 .25', 'blue': '.13 .33 .66', 'light-grey': '.70 .70 .70',
         'black': '.03 .03 .03'}


def masked(root):
    raw = checked(root / 'five/robust.py', MASKED[0])
    literal = ast.parse(raw).body[1].value.args[0].args[0].func.value
    plain = zlib.decompress(literal.value.encode('latin1'), -15)
    assert len(raw) == 2880 and len(plain) == 6606 and sha(plain) == MASKED[1]
    return raw, plain


def inputs(root):
    return {k: json.loads(checked(root/'results/arm-colour'/f'{k}.plan', v))['rows'] for k, v in PLANS.items()}


def setup(scene, rig, original, colour):
    scene._MODEL_CACHE.clear()
    scene.ANGLE, scene.EXTRA = 0.65, 0
    rig.ARM_COLORS.update(original if colour == 'original' else dict.fromkeys(original, PAINT[colour] + ' 1'))


def generate(root, scene, rig, plans, original):
    raw, _ = masked(root)
    (OUT / 'masked.bin').write_bytes(raw)
    membership = {k: ''.join(str(ORDER.index(r['task'])) for r in rows) for k, rows in plans.items()}
    starts, ids = {}, {}
    mesh = Visuals()
    for task in ORDER:
        row = next(r for r in plans['first'] if r['task'] == task)
        setup(scene, rig, original, 'white')
        e = scene.Scene(row)
        white = mesh.capture(e.m, e.d)['shapes']
        setup(scene, rig, original, 'original')
        e = scene.Scene(row)
        default = mesh.capture(e.m, e.d)['shapes']
        assert len(default) == len(white)
        ids[task] = []
        for normal, changed in zip(default, white):
            if normal != changed:
                assert {**normal, 'color': changed['color']} == changed
                assert np.array_equal(changed['color'], np.float32([.95, .95, .95, 1]))
                assert normal['body'].startswith(('L_', 'R_'))
                ids[task].append(normal['i'])
        assert ids[task]
        ref = scene._MODEL_CACHE[task]
        bodies = [i for i in range(1, ref.nbody) if not ref.body(i).name.startswith(('L_', 'R_'))
                  and ref.body_mass[i]]
        fixture = {'marker_insertion': 'cup', 'airpods_insertion': 'case'}.get(task)
        dims = dict(skip=SKIP[task], objects=bodies, fixture=ref.body(fixture).id if fixture else None,
                    home=e.d.qpos[:16].tolist(), ctrl=e.d.ctrl.tolist(),
                    mocap=e.d.mocap_pos.flatten().tolist(), mocap_q=e.d.mocap_quat.flatten().tolist())
        starts[task] = {}
        for name, rows in plans.items():
            by_index = {}
            for i, r in enumerate(rows):
                if r['task'] != task:
                    continue
                values = placement(scene.Scene(r), ref, dims)
                if fixture == 'case':
                    values.append(scene.mate_side(r))
                by_index[str(i)] = values
            assert len(by_index) == 100
            starts[task][name] = by_index
        print(task, len(ids[task]), 'repainted shapes', flush=True)
    spec = save(OUT / 'arm-starts.bin', encode(starts))
    colours = {k: list(map(float, v.split())) for k, v in PAINT.items()}
    with (OUT / 'paint.js').open('w') as f:
        f.write('// Geometry differences from recompiling the PiPER with ARM_COLORS overridden.\n')
        for key, data in (('coatings', colours), ('painted', ids), ('extraStarts', spec),
                          ('armPlans', membership)):
            f.write('export const '+key+'='+encode(data).decode()+';\n')


def trials(plans, runs):
    for plan in ('first', 'final'):
        rows = plans[plan]
        letters = ['jepa', 'jepa_perturbation']
        if runs == 'ear':
            ids = [i for i, r in enumerate(rows) if r['task'] == 'airpods_insertion']
            for i in ids:
                for arm in ['white', 'original']:
                    yield f'{plan}-{i}', arm, rows[i]
        if runs == 'spot':
            for task in ORDER:
                i = next(i for i, r in enumerate(rows) if r['task'] == task)
                for arm in (['red', 'yellow', 'green'] if task in letters else ['blue', 'light-grey', 'black']):
                    yield f'{plan}-{i}', arm, rows[i]


def test(old, new, scene, rig, plans, original, mode, limit):
    policies = {}
    for key, plain in [('robust', unpack(old, 'robust')[1]), ('masked', masked(new)[1])]:
        scope = {'__name__': 'program'}
        exec(compile(plain, '/program.py', 'exec'), scope)
        policies[key] = scope['policy']
    table = csv.writer(sys.stdout, lineterminator='\n')
    table.writerow(['layout', 'task', 'seed', 'arm', 'revision', 'ok', 'steps'])
    cases = list(trials(plans, mode))
    if limit:
        cases = cases[:limit]
    for colour in dict.fromkeys(c for _, c, _ in cases):
        setup(scene, rig, original, colour)
        for layout, arm, row in cases:
            if arm != colour:
                continue
            for key, program in policies.items():
                outcome = scene.run(row, program)
                table.writerow([layout, row['task'], row['seed'], arm, key, int(outcome['success']),
                                outcome.get('steps', 'timeout')])
                sys.stdout.flush()


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('brian', type=Path)
    p.add_argument('original', type=Path)
    p.add_argument('updated', type=Path)
    p.add_argument('mode', choices=['pack', 'ear', 'spot'])
    p.add_argument('--limit', type=int)
    args = p.parse_args()
    assert mujoco.__version__ == '4.2.0'
    plans = inputs(args.updated)
    with environment(args.brian, args.original) as scene:
        from benchmark import rig
        original = rig.ARM_COLORS.copy()
        if args.mode == 'pack':
            generate(args.updated, scene, rig, plans, original)
        else:
            test(args.original, args.updated, scene, rig, plans, original, args.mode, args.limit)
