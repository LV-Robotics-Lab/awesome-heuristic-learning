"""Verify release inputs, write the missing start list, or integrate the CPU scorer.

Run with Python 3.12, NumPy 2.2.6 and MuJoCo 3.15.0. Use --prepare once.
Only a pinned 365b.py and eval.py are executed. No source downloads.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import runpy
import sys
import tempfile
import time
from pathlib import Path

for name in ('VECLIB_MAXIMUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS',
             'NUMEXPR_NUM_THREADS','OMP_NUM_THREADS','BLIS_NUM_THREADS'):
    os.environ[name] = '1'

import mujoco
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import phase_check as pc

UPSTREAM = {
    '365b.py': '03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',
    'scene.npz': '04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc',
    'eval.py': '9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205',
}
FACTORS = ('center_blind','height','direction_center','original')
require = pc.require


def environment(unitree):
    require(mujoco.__version__ == '3.15.0' and np.__version__ == '2.2.6', 'dependency version')
    require(sys.version_info[:2] == (3,12), 'use Python 3.12')
    for name, reference in UPSTREAM.items():
        require(pc.digest((unitree/name).read_bytes()) == reference, 'check upstream ' + name)
    with np.load(unitree/'scene.npz', allow_pickle=False) as archive:
        mjb = archive['mjb'].tobytes()
        require(pc.digest(mjb) == pc.MJB, '16 mm model')
        friction = archive['static'], archive['dynamic'], archive['speed'].item()
    model = mujoco.MjModel.from_binary_path('hand.mjb', {'hand.mjb':mjb})
    state = mujoco.MjData(model)
    require(model.nq == 29 and model.nu == 44 and model.ngeom == 49, 'Dex5-S')
    require(model.opt.timestep == .005 and abs(model.geom_size[48,0]-.008) < 1e-9, 'physics settings')
    require(model.body_parentid[1] == model.body_jntnum[1] == 0, 'fixed wrist')
    mujoco.mj_forward(model,state)
    require(np.allclose(state.xpos[1],pc.POS,rtol=0,atol=1e-15), 'palm position')
    require(np.allclose(state.xmat[1],pc.PALM,rtol=0,atol=1e-15), 'palm axes')
    article = runpy.run_path(str(unitree/'eval.py'))
    require(article['TICKS'] == 3000 and article['CONTROL_HZ'] == 50, 'horizon')
    original = runpy.run_path(str(unitree/'365b.py'))['play']
    return model,state,friction,article,original


def action_hash(actions):
    intro, loop = actions
    require(not intro and np.shape(loop)==(48,22), 'expected one 48 by 22 loop')
    x = np.asarray(loop, dtype=np.float64)
    values = np.rint(x/.014)
    require(np.array_equal(x,values*.014) and values.min()>=-127 and values.max()<=98, 'angles')
    return pc.digest((values+127).astype('u1').tobytes())


def write_json(path, record):
    tmp = path.with_suffix('.part')
    tmp.write_text(json.dumps(record, separators=(',',':'), allow_nan=False)+'\n')
    tmp.replace(path)


def prepare(env, args):
    model,state,friction,article,original = env
    all_rows, info = pc.audit(args.repo)
    drops = pc.releases(args.repo)
    commands = pc.parse_data((args.repo/'docs/lab/pen/inputs.js').read_text(), 'targetCodes')
    require(len(commands)==176, '8x22 poses')
    hashes = [pc.digest(bytes((commands[j*8+(k+i)%48//6]+26)%226
                              for i in range(48) for j in range(22))) for k in range(48)]
    require(len(set(hashes))==48, 'distinct phases')
    plans, jobs, samples = {}, [], []
    max_eye_error = 0.
    sampled = set()
    for group in ['selection','validation']:
        for row in all_rows[group]:
            s = row['seed']
            model.dof_frictionloss[:22] = friction[0]
            eye = tuple(map(float, article['drop'](model,state,s)))
            require(np.array_equal(state.qpos[22:], drops[s]['q']), ('pose',s))
            max_eye_error = max(max_eye_error,max(abs(a-b) for a,b in zip(eye,pc.observe(drops[s]))))
            require(max_eye_error < 1e-12, ('observation',s))
            ticks = {}
            grouped = {}
            for mode,e in pc.masked(eye).items():
                k = pc.tick(pc.phase(e))
                require(k == row[mode+'_tick'], (mode,s,k))
                require(action_hash(original(e)) == hashes[k], ('commands',mode,s,k))
                ticks[mode] = k
                if mode not in FACTORS:
                    continue
                if not row[mode+'_outcome']:
                    grouped.setdefault(k,[]).append(mode)
                elif group == 'validation':
                    flag = row[mode+'_outcome']=='Pass'
                    if (mode,flag) not in sampled:
                        sampled.add((mode,flag))
                        samples.append([s,k,[mode],row[mode+'_native_turns'],int(flag),
                                        row[mode+'_seconds'],row[mode+'_turns'],row[mode+'_outcome']])
            plans[s] = [eye,ticks]
            jobs.extend([s,k,modes] for k,modes in sorted(grouped.items()))
    require(len(jobs)==2599 and len(samples)==8, (len(jobs),len(samples)))
    require(sum('direction_center' in row[2] for row in jobs)==814,'center-only coverage')
    doc = {'center':pc.CENTER_E2,'factors':FACTORS,'files':UPSTREAM,'hashes':hashes,'plans':plans,
           'max_eye_error':max_eye_error,'jobs':jobs,'samples':samples}
    path = args.work/'plan.json'
    if path.exists():
        require(json.loads(path.read_text()) == json.loads(json.dumps(doc)), 'work contains another plan')
    else:
        write_json(path,doc)
    print(len(plans),'initial states,',len(plans)*len(pc.ACTIVE),'original play calls,',
          len(jobs),'additional integrations per engine. Maximum eye delta',max_eye_error)


def integrate(env,args):
    global checked_play
    model,state,friction,article,original = env
    raw = (args.work/'plan.json').read_bytes()
    plan = json.loads(raw)
    require(plan['files']==UPSTREAM and plan['factors']==list(FACTORS), 'plan inputs')
    jobs = plan['samples' if args.smoke else 'jobs']
    tag = 'sample-native' if args.smoke else 'native'
    out = args.work/tag
    out.mkdir(exist_ok=True)
    batch = args.batch
    assert batch > 0
    identity = dict(plan=pc.digest(raw),sample=args.smoke,batch=batch,
                    python=platform.python_version(),numpy=np.__version__,mujoco=mujoco.__version__,
                    system=platform.system(),machine=platform.machine())
    def check(eye):
        nonlocal called
        called += 1
        require(len(eye)==6 and max(abs(a-b) for a,b in zip(eye,stored))<1e-12, ('eye',s))
        candidates = pc.masked(eye)
        actions = None
        for name in modes:
            e = candidates[name]
            require(pc.tick(pc.phase(e))==k==ticks[name], ('phase',name,s))
            result = original(e)
            require(action_hash(result)==plan['hashes'][k], ('actions',name,s))
            if actions is not None:
                require(np.array_equal(actions[1],result[1]), ('shared actions',s))
            actions = result
        return actions
    checked_play = check
    start, count = time.monotonic(),0
    with tempfile.TemporaryDirectory() as tmp:
        # The author's evaluator uses run_path(player)['play'](eye). This tiny
        # adapter masks that *one* observation, then calls the unmodified policy.
        adapter = Path(tmp)/'input.py'
        adapter.write_text('from __main__ import checked_play as play\n')
        for i in range(0,len(jobs),batch):
            chunk = jobs[i:i+batch]
            path = out/f'{i:05d}.json'
            if path.exists():
                prev = json.loads(path.read_text())
                require(prev['identity']==identity and [r[:2] for r in prev['rows']]==[j[:2] for j in chunk],
                        'different batch '+path.name)
                continue
            rows = []
            for s,k,modes,*expected in chunk:
                called = 0
                stored,ticks = plan['plans'][str(s)]
                ok,turns = article['evaluate'](model,state,friction,adapter,s,None)
                require(called==1 and not state.warning.number.any(), ('observation count or warning',s,k))
                require(abs(float(state.time)-60)<1e-8, ('horizon',s,k))
                if expected:
                    require((f'{turns:.2f}',int(ok))==tuple(expected[:2]),(s,k,turns,ok,expected))
                rows.append([s,k,float(turns),int(ok)])
                count += 1
            write_json(path,dict(identity=identity,rows=rows))
            done = i+len(rows)
            print('CPU',done,'/',len(jobs),'wall s',round(time.monotonic()-start,2),
                  'remaining s',round((time.monotonic()-start)*(len(jobs)-done)/count),flush=True)
            if args.limit and count>=args.limit:
                break


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('unitree',type=Path)
    parser.add_argument('--repo',type=Path,default=Path.cwd())
    parser.add_argument('--work',required=True,type=Path)
    parser.add_argument('--batch',type=int,default=16)
    parser.add_argument('--limit',type=int)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--prepare',action='store_true')
    mode.add_argument('--smoke',action='store_true')
    opt = parser.parse_args()
    opt.work.mkdir(parents=True,exist_ok=True)
    ctx = environment(opt.unitree)
    if opt.prepare:
        prepare(ctx,opt)
    else:
        integrate(ctx,opt)
