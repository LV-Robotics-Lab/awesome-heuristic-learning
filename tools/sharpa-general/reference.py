"""Run the pinned development conditions through the native policy and Lift.step."""
import sys, json
from pathlib import Path
from pack import verify

def generate(src):
    verify(src)
    sys.path.insert(0,str(src))
    from lift import Lift
    from scene import cases
    from freeze.nominal.policy import Policy
    current = None
    for row,(case,kind,pair) in enumerate(cases(),1):
        if case.slot!=current:
            current=case.slot
            env=Lift(case)
        obs=env.reset(case)
        p=Policy()
        points=[]
        off=None
        touch=None
        missing=0
        def record(w):
            nonlocal off, touch, missing
            contact=any((int(r[0]) in w.parts) != (int(r[1]) in w.parts) and
                        w.table not in (r[0],r[1]) for r in w.contacts)
            if contact and touch is None:touch=w.steps
            if not w.on_table:
                if off is None:off=w.steps
                if not contact:missing+=1
        while env.status=='running':
            u=p.act(obs)
            if env.steps in (0,10,100,500,1000,1500):
                points.append(dict(ms=env.steps,targets=u.tolist(),qpos=obs['qpos'].tolist()))
            obs=env.step(u,record)
        print(json.dumps(dict(row=row,slot=case.slot,pose=(row-1)%25+1,kind=kind,pair=pair,status=env.status,
                              steps=env.steps,mm=env.height*1000,fz=env.fz,touch=touch,off=off,missing=missing,
                              checks=points)),flush=True)

if __name__=='__main__':generate(Path(sys.argv[1]).resolve())
