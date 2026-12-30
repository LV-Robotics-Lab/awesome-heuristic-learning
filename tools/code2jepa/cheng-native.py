"""Execute the unmodified 999-byte play() with local geometry and callback APIs."""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import platform
import subprocess
import sys

import numpy as np
import sklearn

ROOT = Path(__file__).resolve().parents[2]
DIGEST = 'f34274748530ef92f6d8e7abdb5f6574bacd31a051ed377b9242795296385972'
spec = importlib.util.spec_from_file_location('helpers', ROOT/'docs/lab/code2jepa/cheng-helpers.py')
helpers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helpers)


def program(path):
    src = path.read_bytes()
    if len(src) != 999 or hashlib.sha256(src).hexdigest() != DIGEST:
        raise ValueError('Expected the published program')
    namespace = dict(__name__='cheng')
    exec(compile(src, 'play.py', 'exec'), namespace)
    return namespace['play']


def fixtures():
    script = """
        import {tasks,layouts} from './docs/lab/code2jepa/fixture.js'
        import {chengScene} from './docs/lab/code2jepa/cheng-scene.js'
        console.log(JSON.stringify(tasks.flatMap(task=>layouts.map(seed=>
          chengScene({task,seed,offset:[0,0]})))))
    """
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', script], cwd=ROOT))


def sensor(model, d, mj):
    view = mj.MjData(model)
    view.qpos[:] = d.qpos
    mj.mj_fwdPosition(model, view)
    geoms = []
    for i in range(model.ngeom):
        if model.geom_type[i] not in (5, 6) or 1 <= model.geom_bodyid[i] <= 6:
            continue
        code = 28 if model.geom(i).name == 'guide' else 1
        geoms.append([int(model.geom_type[i]), view.geom_xpos[i].tolist(), view.geom_xmat[i].tolist(),
                      model.geom_size[i].tolist(), code])
    return geoms


def servo(hands):
    return [q for row in hands for q in (*row[:5], row[5]*.5, row[5]*.5)]


def motions(scene, play, read, send, record):
    motion = helpers.Motion(scene)

    def C(*args):
        cloud = helpers.scan(read())
        record('C', helpers.packet(args), len(cloud.p), cloud.mode(4, 80))
        return cloud

    def command(name):
        def call(*args, **kwargs):
            move = motion.plan(name, args, kwargs)
            record(name, move['args'], move['steps'], move['goal'])
            for j in range(1, move['steps']+1):
                send(motion.sample(move, j))
        return call

    play(C, command('m'), command('Z'), command('G'), command('A'), scene['n'], scene['p'])
    for _ in range(40):
        send(motion.hands)


def compare(play):
    for line in sys.stdin:
        scene, views, calls, ctrl = json.loads(line)
        records = []
        commands = []
        it = iter(views)

        def add(*row):
            records.append(row)

        def emitted(hands):
            commands.append(servo(hands))

        motions(scene, play, lambda: next(it), emitted, add)
        assert next(it, None) is None

        def diff(x, y):
            if isinstance(x, (list, tuple)):
                return max((diff(a, b) for a, b in zip(x, y, strict=True)), default=0)
            if isinstance(x, str):
                if x != y:
                    raise ValueError(f'Callback {x!r} differed from {y!r}')
                return 0
            return abs(x-y)

        print(json.dumps(dict(callbacks=len(records), commands=len(commands),
                              max_callback_error=diff(records, calls), max_command_error=diff(commands, ctrl))),
              flush=True)


def trial(scene, play, mj, verbose=False):
    task = scene['task']
    cube, bud, marker = task == 'cube', task == 'bud', task == 'marker'
    model = mj.MjModel.from_xml_string(scene['xml'])
    d = mj.MjData(model)
    assert model.opt.timestep == .002 and model.nu == 14
    d.ctrl[:] = d.qpos[:14] = servo(scene['home'])
    if bud:
        d.qpos[-1] = -1.85
    mj.mj_forward(model, d)
    ids = [model.body(obj['name']).id for obj in scene['pieces']]
    goals = [obj['goal'] for obj in scene['pieces']]
    count = 1 if marker else len(ids)
    starts = d.xpos[ids, :2].copy()
    check = ids+[model.body('face' if cube else 'lid').id] if cube or bud else ids
    fingers = {model.geom(key).id: 1 << i for i, key in enumerate(['L0', 'L1', 'R0', 'R1'])}
    events = {e['tick']: e for e in scene['pushes']}
    turning = placed = stable = tick = 0
    lid_loaded = warning = False
    peak = [0.]*len(ids)
    gripped = [False]*len(ids)
    drift = [0.]*len(ids)
    displacement = []
    callbacks = []
    scans = []
    hinge = None

    def step(hands):
        nonlocal tick, turning, stable, placed, hinge, warning, lid_loaded
        d.ctrl[:] = servo(hands)
        if tick in events:
            e = events[tick]
            k = ids[e['index']]
            a = e['a']
            force = 20*model.body_mass[k]
            d.xfrc_applied[k, :2] = [force*math.cos(a), force*math.sin(a)]
            displacement.append([tick, k, d.xpos[k, :2].copy(), 0.])
        mj.mj_step(model, d, nstep=10)
        d.xfrc_applied[:] = 0
        masks = [0]*len(check)
        for c in d.contact:
            j = c.efc_address
            if j < 0 or d.efc_force[j] <= .002:
                continue
            a, b = c.geom
            for pad, geom in ((a,b),(b,a)):
                other = model.geom_bodyid[geom]
                if pad in fingers and other in check:
                    masks[check.index(other)] |= fingers[pad]
        mj.mj_kinematics(model, d)
        tick += 1
        if tick > 3200:
            raise ValueError('Callback plan exceeded time limit')
        if np.any(d.warning.number) or not all(np.isfinite(arr).all() for arr in (d.qpos,d.qvel,d.qacc)):
            warning = True
        hinge = float(d.qpos[-1]) if cube or bud else None
        if cube and masks == [12,3] and -4*math.pi/9 < hinge < -math.pi/18:
            turning += 1
        if bud and masks[-1]:
            lid_loaded = True
        for move in displacement:
            if tick-move[0] <= 10:
                move[-1] = max(move[-1], math.dist(d.xpos[move[1],:2], move[2]))
        placed = 0
        for i, k in enumerate(ids):
            pos = d.xpos[k]
            R = d.xmat[k]
            x,y,z = pos
            drift[i] = math.dist(pos[:2], starts[i] if cube else goals[i])
            peak[i] = max(float(z), peak[i])
            if (masks[i]&3) == 3 and z > (.09 if marker else .055):
                gripped[i] = True
            if cube:
                ok = abs(hinge+math.pi/2)<.08 and drift[i]<.012 and abs(z-.027)<.003 and R[8]>.985
            elif marker:
                if i:
                    continue
                ok = abs(R[7])>.70 and all(
                    -.002<=z+t*R[7]<=.234 and
                    math.hypot(x+t*R[1]-.145, y+t*R[4]-.12)<.035 for t in [-.075,.075])
            elif bud:
                ok = drift[i]<.006 and abs(z-.029)<.005 and R[8]>.92
            else:
                ok = drift[i]<=.0085 and abs(math.atan2(R[3], R[0]))<=.103 and abs(z-.015)<.002 and R[8]>.985
            placed += int(ok)
        quiet = placed == count and (not bud or hinge >= -.08) and not any(masks)
        stable = stable+1 if quiet else 0

    def report(name, values, n, data):
        callbacks.append(name)
        if name == 'C':
            scans.append(n)
        if verbose:
            print(' ', tick, name, values, n, 'mode '+str(data) if name=='C' else '',
                  'q=', np.round(d.xpos[ids]*1000, 2).tolist(), 'hinge=', round(hinge, 3) if hinge else '')

    motions(scene,play,lambda:sensor(model,d,mj),step,report)
    shifts = [move[-1] for move in displacement]
    reason = ('solver' if warning else 'turn' if cube and turning<8 else
              'grip' if not cube and not all(gripped[:count]) else 'lid-contact' if bud and not lid_loaded
              else 'lid' if bud and hinge<-.08 else 'push' if any(x<=.004 for x in shifts)
              else 'pose' if stable<5 else 'ok')
    return dict(task=task, seed=scene['seed'], ticks=tick, passed=reason=='ok', reason=reason,
                placed=placed, turning=turning, cap=lid_loaded, stable=stable, hinge=hinge,
                peak=peak, grip=gripped, drift=drift, shifts=shifts, scans=scans,
                callbacks=' '.join(callbacks), manual=False)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('program', type=Path)
    ap.add_argument('--check-calls', action='store_true')
    ap.add_argument('--out', type=Path)
    ap.add_argument('--seed', type=int)
    ap.add_argument('--task')
    ap.add_argument('--verbose', action='store_true')
    args = ap.parse_args()
    play = program(args.program)
    if args.check_calls:
        compare(play)
    else:
        import mujoco
        assert mujoco.__version__ == '4.2.0'
        worlds = fixtures()
        results = []
        for world in worlds:
            if args.seed is not None and world['seed'] != args.seed or args.task and world['task'] != args.task:
                continue
            print(world['task'], world['seed'], flush=True)
            r = trial(world, play, mujoco, args.verbose)
            print(' ',r['reason'],r['ticks'],r['placed'],np.round(r['drift'],5),r['hinge'],r['turning'],flush=True)
            results.append(r)
        if args.out:
            summary = dict(fixture=worlds[0]['version'], program_sha256=DIGEST,
                           os=platform.system(), arch=platform.machine(), python=platform.python_version(),
                           numpy=np.__version__, sklearn=sklearn.__version__, mujoco=mujoco.__version__, runs=results)
            args.out.write_text(json.dumps(summary,indent=2,allow_nan=False)+'\n')
