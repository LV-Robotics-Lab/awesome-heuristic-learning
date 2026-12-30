"""Compare private f64 traces and emit scalar verification tables only."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from pack import checked, COMMIT, panels
from native import original


def rows(path):
    values = [json.loads(s) for s in path.read_text().splitlines()]
    data = {(v['panel'],v['seed'],v['mode']):v for v in values}
    assert len(values)==len(data)
    return data


def load(folder, seed, mode, dog):
    x=np.fromfile(folder/f'{seed}-{mode}.f64',dtype='<f8').reshape(1000,41 if dog else 13)
    assert np.isfinite(x).all()
    return x


def peak(a):
    return float(np.abs(a).max())


def check_readback(source, gain, records, start, mode, gyro):
    # A second process executes unmodified CPython sources. Read consecutive
    # observations and infer commands, including hold and override branches.
    if gyro is None:
        source.gain[:]=gain
        source.gain[:,:dict(steer=0,blind=1,pulse=6)[mode]]=0
        obs=np.vstack((start[2:],records[:-1,4:12]))
        commands=np.array([source.action(obs[t],t) for t in range(1000)])
        return peak(commands-records[:,:2])
    actor=source.RestartJam(mode)
    commands=np.empty((1000,12))
    imu=np.zeros(6)
    for t in range(0,1000,2):
        if t:
            imu[3:5]=gyro[t-1]
        info={'torso_upright':records[t-1,37] if t else start, 'imu':imu}
        commands[t:t+2]=actor.action(info)
        assert (records[t:t+2,36]==actor.q.flips).all()
    return peak(commands-records[:,:12])


def reconstruct(x, initial):
    # Independent scoring from post-step browser positions and sensor readings.
    if x.shape[1]==13:
        xy=x[:,2:4]-initial[:2]
        r=np.diff(np.r_[0.,xy[:,0]])/.04-.0001*np.sum(x[:,:2]**2,axis=1)
        assert peak(r-x[:,12])<1e-12
        return dict(score=r.sum(),dx=xy[-1,0],dy=xy[-1,1],max_drift=peak(xy[:,1]))
    u,v=x[:,37],x[:,38]
    r=np.clip((1+u)/2,0,1)*np.clip((5+v)/10,0,1)
    assert peak(r-x[:,35])<1e-12
    good=(u[540:]>.8)&(v[540:]>1)
    recover=np.flatnonzero(np.convolve(good,np.ones(50),'valid')>=46)
    ready=np.flatnonzero(np.convolve((u>.8)&(v>0),np.ones(30),'valid')>=28)
    distance=np.linalg.norm(np.diff(np.vstack((initial[:2],x[:,12:14])),axis=0),axis=1).sum()
    return dict(score=r.sum(),steps=1000,dx=x[-1,12]-initial[0],rolls=x[-1,36],
                end_up=u[-100:].mean(),end_speed=v[-100:].mean(),forward_m=v.sum()*.02,
                acquired_s=ready[0]*.02 if ready.size else -1,path_m=distance,
                before_up=u[499],before_speed=v[499],release_up=u[539],
                remaining_return=r[540:].sum(),regain_s=(recover[0]+1)*.02 if recover.size else -1)


def compare(repo, native, browser, output, limit, strict):
    checked(repo)
    seedset=panels(repo)
    expected={(p,s,m) for p,values in seedset.items() for s in values[:limit]
              for m in (('continue','recover','ease') if p=='quad' else ('steer','blind','pulse'))}
    py, web = rows(native/'native.jsonl'), rows(browser/'browser.jsonl')
    assert expected<=set(py) and expected==set(web)
    stats=defaultdict(list)
    swim=original(repo/'extensions/swimmer/policy.py')
    gain=swim.gain.copy()
    quad=original(repo/'methods/quadruped/restart.py')
    results=[]
    mistakes=[]
    for (panel,seed,mode),b in web.items():
        a=py[panel,seed,mode]
        src=a['published'] or {}
        p,w=a['stats'],b['stats']
        dog=panel=='quad'
        assert dog==(a['kind']=='quad')==(b['kind']=='quad')
        assert set(p)==set(w)
        start=np.asarray(w['start'])
        initial_error=peak(start-np.array(p['start']))
        assert initial_error<1e-14
        if dog: assert abs(w['initial_up']-p['initial_up'])<1e-14
        na=load(native,seed,mode,dog)
        wa=load(browser,seed,mode,dog)
        verified=reconstruct(wa,start)
        for k,v in verified.items():
            assert abs(w[k]-v)<1e-9,(panel,seed,mode,k,w[k],v)
        gyro=None
        if dog:
            gyro=np.fromfile(browser/f'{seed}-{mode}-rates.f64',dtype='<f8').reshape(1000,2)
            assert np.isfinite(gyro).all()
            assert np.array_equal(wa[::2,:12],wa[1::2,:12])
            assert np.array_equal(wa[500:540,:12],np.tile(quad.command,(40,1)))
            # restart.py logs flips after the *next* decision at each row.
            # For a position-by-position comparison realign the diagnostic.
            assert na[0,36]==0
            na[1:,36]=na[:-1,36].copy()
            na[0,36]=0
        delta=check_readback(quad if dog else swim,gain,wa,w['initial_up'] if dog else start,mode,gyro)
        assert delta<1e-12,(seed,mode,delta)
        row=dict(panel=panel,seed=seed,mode=mode,steps=b['steps'],decisions=b['decisions'],
                 overrides=b['overrides'],source_fields=len(src),start_max=initial_error,
                 same_observation_action_max=delta,
                 published_native_max=max((abs(p[k]-v) for k,v in src.items()),default=None))
        columns={'action':(0,12),'position':(12,35),'reward':(35,36),'sensors':(37,41)} if dog else {
            'action':(0,2),'position':(2,7),'velocity':(7,12),'reward':(12,13)}
        for label,(lo,hi) in columns.items():
            row['trajectory_'+label+'_max']=peak(wa[:,lo:hi]-na[:,lo:hi])
        drift=np.flatnonzero(np.max(np.abs(wa-na),axis=1)>1e-9)
        row['first_step_over_1e_9']=int(drift[0]+1) if drift.size else None
        for key in p:
            if key in ('start','steps'):continue
            if key in src:row['study_'+key]=src[key]
            row['native_'+key]=p[key]
            row['browser_'+key]=w[key]
        row['return_error']=abs(w['score']-p['score'])
        if dog and (w['regain_s']>=0)!=(p['regain_s']>=0):
            mistakes.append([mode,seed,p['regain_s'],w['regain_s']])
        stats[panel,mode].append(row)
        results.append(row)
    print(COMMIT,len(results),'runs',sum(r['decisions'] for r in results),'decisions')
    for (panel,mode),group in sorted(stats.items()):
        dog=panel=='quad'
        def peak_of(key):
            return max((v[key] or 0) for v in group)
        print(panel,mode,'published vs native',peak_of('published_native_max'),
              'same observation',peak_of('same_observation_action_max'),
              'episode return',peak_of('return_error'))
        for env in ('native','browser'):
            mean=lambda k: round(float(np.mean([r[env+'_'+k] for r in group])),8)
            print(' ',env,'mean',mean('score'),[sum(r[env+'_regain_s']>=0 for r in group),
                  mean('remaining_return')] if dog else mean('max_drift'))
    print('regain disagreements',mistakes)
    if strict:
        assert limit==40 and len(results)==360
        assert sum(r['source_fields']>0 for r in results)==280
        assert sum(r['decisions'] for r in results)==300000
        assert max(r['published_native_max'] or 0 for r in results)<1.2e-13
        for row in results:
            dog=row['panel']=='quad'
            assert row['same_observation_action_max']<(5e-16 if dog else 4e-15)
            if dog:
                assert row['published_native_max']==0
            else:
                assert row['return_error']<6e-10
        for mode,native_count,web_count in [('continue',2,1),('recover',37,37),('ease',40,40)]:
            group=stats['quad',mode]
            assert sum(v['native_regain_s']>=0 for v in group)==native_count
            assert sum(v['browser_regain_s']>=0 for v in group)==web_count
        assert {m[1] for m in mistakes}=={3627844478,3844868925,3632944942,3707598541,
                                        3982123374,3441302041,3363017203}
    if output:
        output.mkdir(parents=True,exist_ok=True)
        for dog,filename in [(True,'quadruped.csv'),(False,'swimmer.csv')]:
            group=[r for r in results if (r['panel']=='quad')==dog]
            fields=list(dict.fromkeys(k for r in group for k in r))
            with (output/filename).open('w',newline='') as f:
                w=csv.DictWriter(f,fieldnames=fields,lineterminator='\n')
                w.writeheader()
                w.writerows(group)


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('repo',type=Path)
    cli.add_argument('native',type=Path)
    cli.add_argument('browser',type=Path)
    cli.add_argument('--write',type=Path)
    cli.add_argument('--limit',type=int,default=40)
    cli.add_argument('--strict',action='store_true',help='Check the reported Apple arm64 and Chrome results')
    args=cli.parse_args()
    compare(args.repo.resolve(),args.native,args.browser,args.write,args.limit,args.strict)
