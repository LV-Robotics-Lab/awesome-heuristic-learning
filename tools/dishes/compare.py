"""Export measured differences, never a control stream."""
import argparse
import csv
import json
from pathlib import Path
from native import check_sources

def table(dest, rows):
    with dest.open('w',newline='') as stream:
        out=csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator='\n')
        out.writeheader()
        out.writerows(rows)

def compare(source, native, work, root):
    import numpy as np
    info=check_sources(source)
    root.mkdir(parents=True,exist_ok=True)
    browser=json.loads((work/'browser.json').read_bytes())
    assert browser['commit']==info['commit']
    with (source/'results/release.csv').open() as stream:
        release=list(csv.DictReader(stream))
    finals=json.loads((source/'results/audit.json').read_bytes())['plates']
    a=json.loads((root/'native.json').read_bytes())
    b=browser['both']
    assert len(a['rows'])==len(b['rows'])==len(release)==19
    assert a['steps']==b['steps']==22008
    rows=[]
    for j,(orig,n,w) in enumerate(zip(release,a['rows'],b['rows'],strict=True)):
        assert int(orig['plate'])==n['plate']==w['plate']==j+1
        public=dict(grip=int(orig['first_grip']),release=int(orig['separated_step']),
                    later=int(orig['num_later_contacts']),visible=int(orig['visible_at_release']),
                    removal=float(orig['removed_before_rinse_pct']),rear=finals[j]['in_receiver'])
        rec=dict(plate=j+1)
        for key in ('grip','release','later','visible','removal','rear'):
            for kind,data in zip(('author','native','browser'),(public,n,w),strict=True):
                rec[f'{kind}_{key}']=data[key]
        rec['final_center_delta_mm']=1000*float(np.linalg.norm(np.subtract(n['last'],w['last'])))
        rows.append(rec)
    table(root/'compare.csv',rows)
    controls=[]
    official=json.loads((source/'results/controls.json').read_bytes())
    for option in ('left','right','raised'):
        assert browser[option]['steps']==1201
        for k,v in official['park_'+option].items():
            controls.append(dict(intervention=option,metric=k,author=v,
                                 native=a['controls']['park_'+option][k],browser=browser[option]['control'][k]))
    table(root/'controls.csv',controls)
    with np.load(native/'state.npz') as state:
        x,u=state['q'],state['control']
    samples=[]
    for step in json.loads((work/'checkpoints.json').read_bytes()):
        i=step['n']
        joints=np.abs(np.subtract(x[i,:69],step['q'][:69]))
        dish=np.subtract(x[i,69:202],step['q'][69:202]).reshape(19,7)[:,:3]
        torque=None if i==0 else float(abs(u[i-1]-step['motors']).max())
        samples.append(dict(completed_steps=i,max_joint_delta_rad=float(joints.max()),
                            max_torque_delta_Nm=torque,
                            max_served_center_delta_mm=float(1000*np.linalg.norm(dish,axis=1).max())))
    table(root/'checkpoints.csv',samples)
    print("As measured, author / native / browser")
    for key in ('grip','release','later','visible','rear'):
        def count(v):
            if key in ('grip','release'):return int(v is not None)
            return int(bool(v))
        print(key,*[sum(count(r[kind+'_'+key]) for r in rows) for kind in ('author','native','browser')])
    print('Branches',b['branches'])

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('src',type=Path)
    ap.add_argument('run',type=Path,help="Native run with state.npz")
    ap.add_argument('work',type=Path,help="Browser run with private checkpoints.json")
    ap.add_argument('output',type=Path,help="Directory containing native.json")
    args=ap.parse_args()
    compare(args.src,args.run,args.work,args.output)
