"""Use the exact compact policy to diagnose same-pose RGB differences."""

import json
import sys
from pathlib import Path
import numpy as np
from eval.benchmark import audit_policy_source,_instantiate_episode_callable
from native import ROOT,check

def frames(path):
    return [np.fromfile(path.with_suffix(ext),dtype=np.uint8).reshape(128,128,3) for ext in ('.rgb','.wasm')]

def compare(dest):
    check()
    report,code=audit_policy_source(ROOT/'policy.py')
    def fresh():
        return _instantiate_episode_callable(code,report.entrypoint,report.arity)
    tasks=[]
    for task in range(5):
        p=dest/str(task)
        errors=[];masks=[];centers=[];actions=[];correct=0
        for f in sorted(p.glob('*.rgb')):
            a,b=frames(f)
            errors.append(float(abs(a.astype(np.int16)-b).mean()))
            sel=(a.max(2)>130)|(b.max(2)>130)
            masks.append(float(abs(a[sel].astype(np.int16)-b[sel]).mean()))
            if f.stem.endswith('-0'):
                states=[{},{}]
                acts=[fresh()(arr,0,s)[0] for s,arr in zip(states,[a,b])]
                pair=[s[0] for s in states]
                correct+=int(pair[0][0]==pair[1][0]==(0,1,2,4,3)[task])
                actions.append(float(np.max(abs(acts[0]-acts[1]))))
                def xy(plan):
                    return [*plan[1:3],*plan[4:6]] if task!=3 else [*plan[2],*plan[1]]
                if pair[0][0]==pair[1][0]:
                    centers.append(float(np.max(abs(np.array(xy(pair[0]))-xy(pair[1]))))*.22*1000)
        tasks.append(dict(task=task,frames=len(errors),mae_rgb=round(float(np.mean(errors)),5),
            mae_bright=round(float(np.mean(masks)),5),correct_class_on_both=correct,
            initial=len(actions),max_abs_initial_action=round(max(actions),6),
            max_abs_initial_xy_mm=round(max(centers),6) if centers else None))
    return dict(development_seeds=[0,7],modes=['nominal','perturbed'],tasks=tasks)

if __name__=='__main__':print(json.dumps(compare(Path(sys.argv[1])),indent=2))
