"""Independent original Python + native MuJoCo runs on identical RGB."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import sys
for key in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','VECLIB_MAXIMUM_THREADS','BLIS_NUM_THREADS','NUMEXPR_NUM_THREADS'):
    os.environ[key]='1'

import cv2
import mujoco as mj
import numpy as np
import scipy
from observations import Camera

HERE=Path(__file__).resolve().parent
BUNDLE=HERE.parents[1]/'docs/lab/billiards'
cv2.setNumThreads(1)


def plain(value):
    if isinstance(value,np.ndarray):
        return value.tolist()
    if isinstance(value,np.generic):
        return value.item()
    if isinstance(value,set):
        return sorted(value)
    raise ValueError(type(value))


def pair(z):
    return [float(z.real),float(z.imag)]


def measure(group,seed,rgb,model,snapshots):
    import run,robot,solution
    balls=run.layout(group,seed)
    centers,v=solution.play(rgb)
    record={'group':group,'seed':seed,'velocity':pair(v),'sunk':[],'ok':False}
    plan=run.stroke(model,centers,v)
    if plan is None:
        return {**record,'reason':'unreachable'}
    ref,hit,end=plan
    result=robot.execute(model,balls,plan)
    contacts=[[a,b,t] for (a,b),t in result['contacts'].items()]
    state=result.pop('qpos')
    result['contacts']=contacts
    record.update(ok=result['ok'],sunk=result['sunk'],hit=hit,peak=result['peak'])
    if snapshots:
        name=f'{group}-{seed}'
        record.update(result,centers=list(map(pair,centers)),end=end,qhit=ref(hit),balls=balls,
                      dims=state.shape,frame=hashlib.sha256(rgb).hexdigest())
        snapshots.mkdir(parents=True,exist_ok=True)
        (snapshots/(name+'.f64')).write_bytes(state.astype('<f8').tobytes())
        (snapshots/(name+'.json')).write_text(json.dumps(record,default=plain,allow_nan=False))
    return record


def main(opts):
    root=opts.source.resolve()
    sys.path[:0]=[str(root/'env'),str(root)]
    import run,robot
    camera=Camera(BUNDLE)
    sourcehash=hashlib.sha256((root/'solution.py').read_bytes()).hexdigest()
    entries={}
    if opts.published:
        with opts.published.open(encoding='utf-8',newline='') as file:
            entries={(r['group'],int(r['seed'])):r for r in csv.DictReader(file)}
        assert len(entries)==600
    report={'policy':sourcehash,'observations':camera.index['digest'],
            'versions':{'python':sys.version.split()[0],'numpy':np.__version__,'scipy':scipy.__version__,
                        'mujoco':mj.__version__,'opencv':cv2.__version__}}
    models={}
    rows=[]
    for group in run.GROUPS:
        count=7 if group=='dense' else 4
        for seed in range(918240600,918240800):
            key=f'{group}-{seed}'
            if opts.cases and key not in opts.cases:
                continue
            if count not in models:
                models[count]=robot.model(count)
            row=measure(group,seed,camera.frame(group,seed),models[count],opts.snapshots)
            if entries:
                other=entries[group,seed]
                row['sameOutcome']=bool(int(other['ok']))==row['ok']
                row['velocityDelta']=float(np.max(np.abs(np.array(row['velocity'])-[float(other['vx']),float(other['vy'])])))
            rows.append(row)
            if not row['ok'] or len(rows)%50==0:
                print(len(rows),key,row['sunk'],row['ok'],flush=True)
    report['counts']={g:{'ok':sum(1 for r in rows if r['group']==g and r['ok']),
                         'total':sum(1 for r in rows if r['group']==g)} for g in run.GROUPS}
    if entries:
        report['sameOutcome']=sum(1 for r in rows if r['sameOutcome'])
        report['maxVelocityDelta']=max(r['velocityDelta'] for r in rows)
    print(report,flush=True)
    if opts.output:
        report['rows']=rows
        opts.output.write_text(json.dumps(report,default=plain,allow_nan=False,separators=(',',':'))+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('cases',nargs='*')
    parser.add_argument('--output',type=Path)
    parser.add_argument('--published',type=Path)
    parser.add_argument('--snapshots',type=Path)
    main(parser.parse_args())
