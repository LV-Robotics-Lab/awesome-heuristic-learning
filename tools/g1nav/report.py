"""Compare full traces. Inputs are raw outputs from native.py and browser.mjs."""
from argparse import ArgumentParser
from collections import Counter
from hashlib import sha256
import csv
import json
from pathlib import Path

import numpy as np

COURSES=('slalom','beam','threshold','turn','tour','rubble')
SEEDS=(42,43,44,*range(1788451625,1788451635))


def load_result(root,key):
    result=json.loads((root/(key+'.json')).read_bytes())
    raw=(root/(key+'.f64')).read_bytes()
    frames=np.frombuffer(raw,dtype='<f8').reshape(-1,129)
    assert np.isfinite(frames).all() and len(frames)==round(result['seconds']*50)
    assert result['scans']==(len(frames)+14)//15
    assert result['clean_point']==(result['reached'] and result['peak_point_n']<=15)
    return result,frames,sha256(raw).hexdigest()


def info(t,frames,sig):
    return dict(ticks=len(frames),seconds=round(t['seconds'],3),goals=t['goals_reached'],
                reached=int(t['reached']),clean=int(t['clean_point']),pair_N=t['peak_pair_n'],
                point_N=t['peak_point_n'],scans=t['scans'],travel_m=round(t['distance_m'],6),
                peak_mps=round(t['peak_1s_mps'],6),sha256=sig)


def pair(root,course,seed):
    key=f'{course}-{seed}'
    a,x,s=load_result(root/'native',key)
    b,y,t=load_result(root/'trace',key)
    c,z,u=load_result(root/'plain',key)
    logs=json.loads((root/'trace'/(key+'.events.json')).read_bytes())
    # Trace collection must not alter the computation, even at the last bit.
    assert b==c and t==u and np.array_equal(y,z), key
    steps=len(y)
    h=logs['hist']
    assert h['63']==b['scans'] and h['96']==steps and h['126']==1
    assert h['57']==h['299']==h['300']==4*steps
    # Beyond the four committed and four predictor ticks, some planners
    # try candidate motions against separate copies of the physical state.
    previews=logs['calls']['mujoco.mj_step']-8*steps
    assert previews>=0 and previews%4==0
    assert bool(previews)==(course in ('turn','rubble'))
    assert logs['calls']['mujoco.mj_multiRay']==b['scans']
    assert h['88']==h['89']==2*logs['calls']['hl_rooms.stack.Balance.sense']
    assert h['89']==2*((steps+13)//15)
    n=min(len(x),len(y))
    mm=1000*np.linalg.norm(x[:n,:2]-y[:n,:2],axis=1)
    target=np.max(abs(x[:n,100:]-y[:n,100:]))
    return dict(course=course,seed=seed,goals=a['goals_total'],
                **{'native_'+k:v for k,v in info(a,x,s).items()},
                **{'chrome_'+k:v for k,v in info(b,y,t).items()},
                compared=n,preview_steps=previews,delta_time_s=round(b['seconds']-a['seconds'],3),
                peak_xy_mm=round(mm.max(),6),peak_xy_tick=1+int(np.argmax(mm)),
                peak_target_rad=round(target,9),events=logs['n'],nested_calls=logs['nested'],
                plain_sha256=u),logs


def summary(rows):
    def total(k):return sum(r[k] for r in rows)
    worst=max(rows,key=lambda r:r['peak_xy_mm'])
    return dict(starts=len(rows),native_clean=total('native_clean'),chrome_clean=total('chrome_clean'),
                same_result=sum(all(r['native_'+k]==r['chrome_'+k] for k in ('reached','goals','clean')) for r in rows),
                same_ticks=sum(r['delta_time_s']==0 for r in rows),
                unchanged=sum(r['chrome_sha256']==r['plain_sha256'] for r in rows),
                scans=total('chrome_scans'),events=total('events'),nested=total('nested_calls'),
                native_ticks=total('native_ticks'),chrome_ticks=total('chrome_ticks'),
                plant_steps=4*total('chrome_ticks'),prediction_steps=4*total('chrome_ticks'),
                preview_steps=total('preview_steps'),
                peak_mm=worst['peak_xy_mm'],worst=[worst['course'],worst['seed']])


def run(root,out):
    out.mkdir(exist_ok=True,parents=True)
    rows=[]
    counts=Counter()
    events=Counter()
    for seed in SEEDS:
        for scene in COURSES:
            r,log=pair(root,scene,seed)
            rows.append(r)
            counts.update(log['calls'])
            events.update(log['hist'])
    stats=dict(all=summary(rows),first_three=summary(rows[:18]),other_ten=summary(rows[18:]),
               courses={c:summary([r for r in rows if r['course']==c]) for c in COURSES},
               emitted_lines=events,calls=counts)
    print(stats['all'])
    with (out/'trials.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    (out/'verification.json').write_text(json.dumps(stats,sort_keys=True,indent=2)+'\n')


if __name__=='__main__':
    p=ArgumentParser(description=__doc__)
    p.add_argument('runs',type=Path)
    p.add_argument('out',type=Path)
    args=p.parse_args()
    run(args.runs,args.out)
