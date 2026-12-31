"""Run the frozen policy and the archive example with the pinned Python environment."""
import argparse
from pathlib import Path
import sys
import json
import numpy as np
import mujoco
from build import verify

MODES = {'479': ('freeze/nominal', 'experiments/final'), '201': ('experiments/201','experiments/201')}


def features(fields, cube, table):
    times, height, force, on = fields['metrics'].T
    hold = []
    for n, (a, b) in enumerate(zip(fields['offsets'], fields['offsets'][1:])):
        hand = set()
        for x, y in fields['contacts'][a:b, :2].astype(int):
            if cube in (x, y) and table not in (x, y):
                hand.add(int(x if y == cube else y))
        hold.append(sorted(hand))
    loose = [i for i, h in enumerate(hold) if not h and not on[i]]
    return dict(steps=len(times)-1, first_contact=next(i for i,v in enumerate(hold) if v),
                last_table=int(np.flatnonzero(on)[-1]), lift_mm=float(height[-1]*1000),
                prior_mm=float(height[-2]*1000), min_support_n=float(force[on==0].min()),
                passes=np.flatnonzero((height>=.2)&(force>0)&(on==0)).tolist(),
                unsupported_ms=loose, terminal=hold[-1])


def delta(trial, reference):
    result = {}
    for key in ('qpos','qvel','ctrl','qfrc_applied','wrist_pose','wrist_twist','metrics',
                'contacts','offsets','commands'):
        a, b = trial[key], reference[key]
        if a.shape != b.shape:
            result[key] = [list(a.shape),list(b.shape)]
        else:
            result[key] = float(np.abs(a-b).max())
    return result


def native(src, scratch):
    verify(src)
    assert (mujoco.__version__, np.__version__) == ('3.6.0','1.26.4')
    sys.path.insert(0,str(src))
    from run import verified_env, Trace, load_policy
    env = verified_env()
    out = dict(python=sys.version.split()[0], numpy=np.__version__, mujoco=mujoco.__version__)
    scratch.mkdir(exist_ok=True,parents=True)
    for key, (program, location) in MODES.items():
        policy = load_policy(src/program/'policy.py')
        trace = Trace()
        env.reset()
        trace.record(env)
        actions = []
        while env.status=='running':
            row = policy.act(env.observe())
            actions.append(row.copy())
            env.step(row, trace.record)
        folder = scratch/key
        folder.mkdir(exist_ok=True)
        trace.save(folder, actions)
        with np.load(folder/'trajectory.npz') as f, np.load(src/location/'trajectory.npz') as p:
            recorded={k:f[k] for k in f.files}
            report=features(recorded, env.cube, env.table)
            assert env.status=='review' and report['passes']==[report['steps']]
            assert np.array_equal(p['commands'],recorded['commands'])
            out[key]=dict(status=env.status,author=features(p,env.cube,env.table),
                          native=report,delta=delta(recorded,p))
            print(key,report)
            (folder/'input.bin').write_bytes(recorded['commands'].astype('<f8').tobytes())
    (scratch/'native.json').write_text(json.dumps(out,indent=2)+'\n')


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source',type=Path)
    ap.add_argument('work',type=Path)
    args=ap.parse_args()
    native(args.source.resolve(),args.work.resolve())
