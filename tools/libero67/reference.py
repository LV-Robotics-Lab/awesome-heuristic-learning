"""Evaluate unchanged benchmark. Optional shadow dynamics on the very same commands."""
import argparse
import hashlib
from pathlib import Path
import time

import numpy as np

from native import DOCS, HERE, reduced, upstream, dump


def run(env,starts,lang,s,controller,push_seed,seed,mj,args):
    factory = controller.load()
    sim = env.sim
    original = sim.data._data
    if args.shadow:
        lean, _ = reduced(env,args.assets,mj)
        alt = mj.MjData(lean)
    old_step, old_set, old_forward = sim.step, env.set_init_state, sim.forward
    old_act = s.act
    old_assess = s.Assessment
    out = args.out.open('w')
    cases = 0
    compared = 0
    worst = dict(qpos=0.,qvel=0.,xpos=0.,site_xpos=0.)
    clock = time.monotonic()

    def set_state(state):
        sim.forward=old_forward
        obs = old_set(state)
        mj.mj_resetData(lean,alt)
        alt.time=original.time
        for key in ('qpos','qvel','ctrl','qacc_warmstart','xfrc_applied','qfrc_applied'):
            getattr(alt,key)[:]=getattr(original,key)
        sim.forward=forward
        return obs

    def forward():
        alt.ctrl[:]=original.ctrl
        alt.xfrc_applied[:]=original.xfrc_applied
        mj.mj_forward(lean,alt)
        return old_forward()

    def step():
        nonlocal compared
        alt.ctrl[:]=original.ctrl
        alt.xfrc_applied[:]=original.xfrc_applied
        mj.mj_step(lean,alt)
        ret=old_step()
        compared+=1
        for key in worst:
            delta=float(np.max(np.abs(getattr(alt,key)-getattr(original,key))))
            if delta>worst[key] and not worst[key]:print("First difference",key,compared,delta,flush=True)
            worst[key]=max(delta,worst[key])
        return ret

    def act(policy,x,front,wrist,pose):
        action = old_act(policy,x,front,wrist,pose)
        t = len(rows)
        if not phases or phases[-1][1]!=policy.b:
            phases.append([t,policy.b])
        requests.append(int(front is not None)+2*int(wrist is not None))
        if action is not None:
            rows.append(action.copy())
        return action

    class Assessment(old_assess):
        def report(self,z):
            r = super().report(z)
            for x in r['forces']:
                events.append([x['type'],x['start'],x.get('end'),x.get('samples'),x.get('end_touch')])
            return r

    s.Assessment=Assessment
    s.act=act
    try:
        for j in args.reset:
            for mode in args.mode:
                freeze = mode.endswith('-frozen')
                push = mode.split('-')[0]
                if args.shadow and (cases==0 or args.shadow=='all'):
                    sim.step, env.set_init_state = step, set_state
                else:
                    sim.step, env.set_init_state, sim.forward = old_step, old_set, old_forward
                rows,phases,requests,events=[],[],[],[]
                info=s.episode(env,starts[j],lang,factory,1,1,j,push,push_seed(1,1,j),freeze,None)
                entry=dict(j=j,mode=mode,phases=phases,requests=''.join(map(str,requests)),events=events,**info)
                assert len(rows)==info['steps']
                assert info['actions_sha256']==hashlib.sha256(np.asarray(rows,'<f8').tobytes()).hexdigest()
                print(dump(entry),file=out,flush=True)
                cases+=1
                print(cases,j,mode,info['steps'],info['success'],round(time.monotonic()-clock,2),flush=True)
                if cases==1 and args.shadow:
                    print('Shadow',compared,dump(worst),flush=True)
    finally:
        sim.step, env.set_init_state, sim.forward = old_step, old_set, old_forward
        s.act=old_act
        s.Assessment=old_assess
        out.close()
    if args.shadow:
        print('Shadow',compared,dump(worst),flush=True)
        assert not any(worst.values()),worst


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('src',type=Path)
    parser.add_argument('lib',type=Path)
    parser.add_argument('--mode',nargs='+',default=['both','both-frozen','basket','basket-frozen',
                                                        'item','item-frozen','none','none-frozen'])
    parser.add_argument('--reset',nargs='+',type=int,default=range(30,50))
    parser.add_argument('--assets',type=Path,default=DOCS)
    parser.add_argument('--out',type=Path,default=HERE/'native.jsonl')
    parser.add_argument('--shadow',choices=['first','all'])
    args=parser.parse_args()
    with upstream(args.src.resolve(),args.lib.resolve()) as setup:
        run(*setup,args)
