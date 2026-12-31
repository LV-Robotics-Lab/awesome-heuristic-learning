"""Run the two pinned Python policies in the original MuJoCo evaluation."""
from collections import Counter
from pathlib import Path
from unittest.mock import patch
import argparse
import json
import platform
import sys

import mujoco as mj
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from prepare import check, records, Separate, TASKS, REVISION, ORIGINAL, RELEASE

REVERSE_MISSES = ('207118928615574724', '614098493425898056', '489991438566666858',
                  '651061212410394331', '73346110176081129')


def cases(plan):
    for seed,reverse in [('20007',False)] + [(n,True) for n in REVERSE_MISSES]:
        for old in (True,False):
            yield ('disturb','double_reverse' if reverse else 'double',seed,old)
    for n in ('20013','20004','20028','229256558673981022','349552428945442379'):
        yield ('disturb','double',n,False)
    for task,key in TASKS.items():
        for mode in ('stock','shift5'):
            yield task,mode,plan['group_seeds'][key][0],False


def key(row):
    return row['task'],row['mode'],row['seed'],row['policy']=='original'


def run(task,mode,seed,old,bench):
    events, probes, times, forces=[],[],0,[]
    def observe(k,m,d,agent):
        nonlocal times
        times+=1
        changed=not events or events[-1][1:]!=[agent.phase,int(agent.i)]
        if changed:
            events.append([k,agent.phase,int(agent.i)])
        if np.any(d.xfrc_applied[19:,:2]):
            forces.append(k)
        if changed or k%250==0:
            probes.append([k,d.ctrl.tolist(),d.qpos.tolist()])
    policy=bench.Copula if old else bench.Policy
    record=bench.run(TASKS[task],int(seed),policy,shift=5 if mode=='shift5' else 0,
                     force=2 if mode.startswith('double') else 1,
                     reverse=mode=='double_reverse',observe=observe)
    assert record.pop('seed')==int(seed)
    if mode.startswith('double') or task=='disturb':
        assert forces==list(range(record['push_step'],record['push_step']+55))
    return dict(task=task,mode=mode,seed=seed,revision='richard-base' if old else 'richard',
                result=record,ticks=times,events=events,probes=probes)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--limit',type=int)
    p.add_argument('--local-rounding',action='store_true',help="use platform default NumPy uniform rounding")
    args=p.parse_args()
    root=args.checkout.resolve()
    plan=check(root)
    import bench
    logs={}; groups=Counter();released=Counter()
    for row in records(root):
        if row['policy'] not in ('original','release'):continue
        assert key(row) not in logs
        logs[key(row)]=row
        if key(row)[2] in plan['group_seeds']['double'] or not row['mode'].startswith('double'):
            group='/'.join([row['task'],row['mode'],row['policy']])
            groups[group]+=1
            released[group]+=int(row['passed'])
    assert len(groups)==14 and set(groups.values())=={1000}
    trials=[]
    jobs=list(cases(plan))[:args.limit]
    for task,mode,seed,old in jobs:
        archive=logs[TASKS[task],mode,seed,old]
        with patch.object(np.random,'default_rng',np.random.default_rng if args.local_rounding else Separate):
            r=run(task,mode,seed,old,bench)
        observed=r['result']
        compare=('passed','seconds','reason','push_mm','push_target','push_step','push_index','moves','max_error_mm')
        r['published']={k:archive[k] for k in compare if k in archive}
        r['difference']=[k for k in compare if k in archive and observed.get(k)!=archive.get(k)]
        print(len(trials)+1,task,mode,seed,r['revision'],observed['passed'],observed['seconds'],
              observed.get('moves'),r['difference'],flush=True)
        trials.append(r)
    out=dict(commit=REVISION,sha256={'richard':RELEASE,'richard-base':ORIGINAL},
             python=platform.python_version(),numpy=np.__version__,mujoco=mj.__version__,
             machine=platform.machine(),rounding='native' if args.local_rounding else 'separate',
             published=dict(released),trials=trials)
    with args.output.open('x') as stream:json.dump(out,stream,separators=(',',':'),allow_nan=False)


if __name__=='__main__':main()
