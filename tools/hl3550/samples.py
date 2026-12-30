"""Capture RGB and transforms together at development poses for the sensor test."""
import json,sys
from pathlib import Path
import numpy as np
from env.arena import Arena,_build_task_xml
from eval.benchmark import audit_policy_source,_instantiate_episode_callable
from native import ROOT,check

def snapshot(arena,rgb,p):
    d=arena.data
    attrs=['geom_xpos','geom_xmat','cam_xpos','cam_xmat']
    p.with_suffix('.rgb').write_bytes(rgb.tobytes())
    p.with_suffix('.json').write_text(json.dumps({k:getattr(d,k).ravel().tolist() for k in attrs}))

def samples(dest):
    check()
    report,code=audit_policy_source(ROOT/'policy.py')
    for task in range(5):
        p=dest/str(task)
        p.mkdir(exist_ok=True,parents=True)
        (p/'scene.xml').write_text(_build_task_xml(task))
        for mode in range(2):
            game=Arena(task,0,bool(mode))
            for seed in (0,7):
                f=_instantiate_episode_callable(code,report.entrypoint,report.arity)
                s={}
                rgb=game.reset(seed=seed)
                for t in range(game.max_steps):
                    if t in (0,20,50,85,108) or (task==3 and t in (25,30,35,40,45)):
                        snapshot(game,rgb,p/f'{mode}-{seed}-{t}')
                    view=rgb.copy()
                    view.setflags(write=False)
                    act,s=f(view,t,s)
                    rgb,done,info=game.step(act)
                    if done:break
                print(task,mode,seed,game.step_count,info['success'],flush=True)
            game.close()

if __name__=='__main__':samples(Path(sys.argv[1]))
