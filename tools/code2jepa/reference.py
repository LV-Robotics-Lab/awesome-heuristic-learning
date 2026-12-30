"""Native control and contact checks for the local Code2JEPA fixture."""
import argparse
import hashlib
import json
import math
import platform
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
DIGEST = '07a380b1d2962cd1d71981f16c9c22088e6b36819f3b35501c185fb4a6939d78'


def source(path):
    blob = path.read_bytes()
    if len(blob) != 3517 or hashlib.sha256(blob).hexdigest() != DIGEST:
        raise ValueError('Expected the pinned 3,517-byte file')
    env = dict(__name__='code2jepa')
    exec(compile(blob, 'code2jepa.py', 'exec'), env)
    return env['Policy']


def compare(policy):
    """Check browser commands on identical observations in an in-memory pipe."""
    for line in sys.stdin:
        task, rows = json.loads(line)
        act = policy(task)
        worst = 0
        for i, (observation, actual) in enumerate(rows):
            if task == 'cube':
                observation = tuple(observation)
            else:
                pieces, lid = observation
                observation = [tuple(item) for item in pieces], lid
            expected = act(observation, i)
            for a, b in zip(expected, actual, strict=True):
                for x, y in zip(a, b, strict=True):
                    if not math.isfinite(x) or not math.isfinite(y):
                        raise ValueError(f'Nonfinite action at command {i}')
                    worst = max(worst, abs(x-y))
        print(json.dumps(dict(commands=len(rows), max_abs=worst)), flush=True)


def fixtures():
    script = """
        import {build,tasks,layouts} from './docs/lab/code2jepa/fixture.js'
        console.log(JSON.stringify(tasks.flatMap(task=>layouts.map(seed=>
          build({task,seed,offset:[0,0]})))))
    """
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', script], cwd=ROOT))


def servos(hands, cube):
    out = []
    for h in hands:
        if cube:
            x, y, z, roll, gap = h
            yaw = 0
        else:
            x, y, z, yaw, roll, gap = h
        out += [x, y, z, yaw, roll, gap/2, gap/2]
    return out


def score_pose(task, position, R, drift, angle, goal):
    x, y, z = position
    if task == 'cube':
        return abs(angle-math.pi/2) < .08 and abs(z-.033) < .003 and R[8] > .985 and drift < .012
    if task == 'marker':
        dx, dy, dz = R[1], R[4], R[7]

        def radial(at):
            return math.hypot(x+dx*at-goal[0], y+dy*at-goal[1])

        tip = z-.077*dz
        return (dz > .65 and -.001 <= tip < .016 and radial(-.077) < .035
                and radial((.078-z)/dz) < .031 and z+.077*dz > .093)
    if task == 'bud':
        return drift < .008 and abs(z-.0475) < .004 and R[7] > .95
    return (drift <= .0085 and abs(math.atan2(R[3], R[0])) <= .103
            and abs(z-.010) < .002 and R[8] > .985)


def trial(scene, policy, mj, np):
    task = scene['task']
    cube, bud = task == 'cube', task == 'bud'
    model = mj.MjModel.from_xml_string(scene['xml'])
    d = mj.MjData(model)
    assert model.opt.timestep == .002 and model.nu == 14
    d.ctrl[:] = d.qpos[:14] = servos(scene['home'], cube)
    if bud:
        d.qpos[-1] = -1.85
    mj.mj_forward(model, d)
    pieces = scene['pieces']
    ids = [model.body(obj['name']).id for obj in pieces]
    goals = [obj['goal'] for obj in pieces]
    initial = d.xpos[ids].copy()
    extras = ['face'] if cube else ['lid'] if bud else []
    check = ids + [model.body(k).id for k in extras]
    fingers = {model.geom(n).id: 1 << i for i, n in enumerate(['L0', 'L1', 'R0', 'R1'])}
    events = {evt['tick']: evt for evt in scene['pushes']}
    cap = False
    stopped = False
    peak, grip = np.zeros(len(ids)), [False]*len(ids)
    turning = stable = 0
    displaced = []
    act = policy(task)
    for i in range(scene['limit']):
        if cube:
            obs = tuple(d.xpos[ids[0], :2])
        else:
            rows = [(*d.xpos[k].tolist(), math.atan2(d.xmat[k, 3], d.xmat[k, 0]), *g)
                    for k, g in zip(ids, goals)]
            obs = rows, float(d.qpos[-1]) if bud else None
        hands = act(obs, i)
        d.ctrl[:] = servos(hands, cube)
        if i in events:
            e = events[i]
            k, a = ids[e['index']], e['a']
            force = model.body_mass[k]*20
            d.xfrc_applied[k, :2] = [force*math.cos(a), force*math.sin(a)]
            displaced.append([i, k, d.xpos[k, :2].copy(), 0.])
        mj.mj_step(model, d, nstep=10)
        masks = [0]*len(check)
        for contact in d.contact:
            address = contact.efc_address
            if address < 0 or d.efc_force[address] <= .002:
                continue
            a, b = contact.geom
            for pad, other in [(a, b), (b, a)]:
                obj = model.geom_bodyid[other]
                if pad in fingers and obj in check:
                    masks[check.index(obj)] |= fingers[pad]
        d.xfrc_applied[:] = 0
        # Compute positions after integration. The browser uses the free-joint
        # quaternion directly. This check instead uses MuJoCo kinematics.
        mj.mj_kinematics(model, d)
        hinge = float(d.qpos[-1]) if bud or cube else None
        if cube and masks == [3, 12] and d.xpos[ids[0], 2] > .1 and math.pi/18 < hinge < 4*math.pi/9:
            turning += 1
        if bud and masks[-1]:
            cap = True
        for moved in displaced:
            j, k, origin, delta = moved
            if i-j < 10:
                moved[3] = max(delta, math.dist(d.xpos[k, :2], origin))
        placed, drift = 0, []
        for j, k in enumerate(ids):
            p, R = d.xpos[k], d.xmat[k]
            peak[j] = max(p[2], peak[j])
            if ((masks[j] & 3) == 3 or (masks[j] & 12) == 12) and p[2] > (.12 if task == 'marker' else .045):
                grip[j] = True
            drift.append(math.dist(p[:2], initial[j, :2] if cube else goals[j]))
            placed += int(score_pose(task, p, R, drift[-1], hinge, goals[j]))
        quiet = placed == len(ids) and (not bud or hinge >= -.08) and not any(masks)
        stable = stable+1 if quiet else 0
        if np.any(d.warning.number) or not all(np.all(np.isfinite(a)) for a in (d.qpos, d.qvel, d.qacc)):
            stopped = True
            break
    shifts = [record[3] for record in displaced]
    reason = ('solver' if stopped else 'grip' if not all(grip) else 'turn' if cube and turning < 10
              else 'lid-contact' if bud and not cap else 'lid' if bud and hinge < -.08
              else 'push' if sum(s > .004 for s in shifts) < len(events)
              else 'pose' if stable < 5 else 'ok')
    return dict(task=task, seed=scene['seed'], ticks=i+1, passed=reason == 'ok', reason=reason,
                placed=placed, turning=turning, cap=cap, stable=stable, hinge=hinge,
                peak=peak.tolist(), grip=grip, drift=drift, shifts=shifts, manual=False)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('program', type=Path, help='Pinned original code2jepa.py')
    ap.add_argument('--check-commands', action='store_true')
    ap.add_argument('--out', type=Path, default=Path('native.json'))
    args = ap.parse_args()
    constructor = source(args.program)
    if args.check_commands:
        compare(constructor)
    else:
        import mujoco
        import numpy
        assert mujoco.__version__ == '4.2.0'
        worlds = fixtures()
        results = []
        for world in worlds:
            measured = trial(world, constructor, mujoco, numpy)
            print(measured['task'], measured['seed'], measured['reason'], flush=True)
            results.append(measured)
        summary = dict(fixture=worlds[0]['version'], program_sha256=DIGEST,
                       os=platform.system(), arch=platform.machine(), python=platform.python_version(),
                       numpy=numpy.__version__, mujoco=mujoco.__version__, runs=results)
        args.out.write_text(json.dumps(summary, indent=2, allow_nan=False)+'\n')
