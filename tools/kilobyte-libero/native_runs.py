"""Compare original CPU runs with the independent browser implementation."""
import sys
import os
from pathlib import Path
import numpy as np

upstream,work=map(lambda x:Path(x).resolve(),sys.argv[1:3])
work.mkdir(exist_ok=True,parents=True)
os.chdir(work)
sys.path.insert(0,str(upstream/'bookfix'))
from physical import Measured
from trial import check_source,episode,GOALS
import mujoco as mj

class Observed(Measured):
    def step(self,action):
        ok=super().step(action)
        rel=(self.d.body('black_book_1_main').xpos-self.d.site(GOALS[5]).xpos)*1000
        self.trace.append(np.r_[self.d.qpos,self.d.qvel,rel,self.d.ctrl].copy())
        return ok

def run(start,seed,policy):
    name=f'{start}-{seed}-{policy}'
    out=work/name
    out.mkdir(exist_ok=True)
    if (out/'extra.npz').is_file():return
    env=Observed(5)
    env.trace=[]
    try:
        f=check_source(upstream/('shift' if policy==994 else 'bookfix')/'policy.py')
        l,n=(481307,164273) if start=='matched' else (883491,529481)
        episode(env,seed,f,out,l,n)
        a=np.load(out/f'5-{seed:02}.npz')
        assert len(env.trace)==530
        assert a['invalid']==-1
        np.savez_compressed(out/'extra.npz',trace=env.trace,floor=[r[0] and r[1] for r in env.tail])
        print(name, bool(all(a['success'][-10:]) and np.min(a['grip'][-10:])>.07),
             'refZ',np.round(env.tail[-1][2][2],4),'tilt',np.round(env.tail[-1][3],3),flush=True)
    finally:env.close()

if __name__=='__main__':
    cases=sys.argv[3:] or [f'{g}-{k}-{b}' for g,b in [('matched',990),('matched',994),('fresh',990)] for k in range(10,50)]
    for arg in cases:
        start,seed,policy=arg.split('-')
        run(start,int(seed),int(policy))
