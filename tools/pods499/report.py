"""Join independent runs by seed only after live simulation finishes.

For every browser run, give the original 499-byte program exactly the
observation and encoder values seen in that run. Compare each emitted target.
Neither this check nor either result log is imported by the live player.
"""
import argparse
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
from runpy import run_path
import sys

import numpy as np
from native import original, FILES


def load(file):
    return json.loads(file.read_text())


def same_feedback(play, sample, actions):
    q=actions[:, :6]
    n=len(q)
    generated=np.empty_like(q)
    reads=0
    def z():
        nonlocal reads
        reads += 1
        assert k>0
        return float(actions[k-1,6])
    stream=play(np.array(sample['eye']), z)
    for k in range(n):
        ear,target=next(stream)
        assert ear==actions[k,7] and stream.gi_frame.f_locals['j']==actions[k,8]
        generated[k]=target
    # The score driver fetches a tuple before checking the 4,000-command limit.
    k=n
    unused=next(stream,None)
    assert sample['result']['timeout'] or unused is None
    assert sample['reads']==reads
    assert reads==sample['counts']['probe']+sample['counts']['decision']
    assert sample['table']==[x.decode() for x in play.__code__.co_consts if isinstance(x,bytes)]
    assert all(sample['counts'][op]==n for op in ('command','apply','move','contacts'))
    error=float(np.max(np.abs(q-generated)))
    assert error<1e-11, error
    return error


def compare(play, records, native, browser, seed, branches):
    ref=records[seed]
    cpu=load(native/f'{seed}.json')
    sample=load(browser/f'{seed}.json')
    web=sample['result']
    rows=ref,cpu,web
    assert all(x['seed']==seed and x['version']==499 and x['stress']==ref['stress'] for x in rows)
    data=(browser/f'{seed}.bin').read_bytes()
    assert sample['sha256']==hashlib.sha256(data).hexdigest()
    actions=np.frombuffer(data,dtype='<f8').reshape(-1,9)
    assert np.isfinite(actions).all() and len(actions)*10==web['steps']
    with np.load(native/f'{seed}.npz',allow_pickle=False) as host:
        assert hashlib.sha256(host['ctrl'].tobytes()).hexdigest()==cpu['commands_sha256']
        assert len(host['ctrl'])*10==cpu['steps']
        obs=float(np.max(np.abs(host['eye']-sample['eye'])))
        assert obs<1e-13
        schedule=('align','descend','pinch','lift','transfer','approach','offset','probe','insert','release','clear')
        phases=np.asarray(schedule)[actions[:,8].astype(int)]
        same=bool(np.array_equal(phases,host['phase']) and np.array_equal(actions[:,7],host['owner']))
        # Identify the first schedule split from the two independent runs.
        if not same:
            count=min(len(phases),len(host['phase']))
            changes=np.flatnonzero(phases[:count]!=host['phase'][:count])
            if changes.size:
                at=int(changes[0])
                if at and phases[at-1]=='probe':
                    branches[str(seed)]=dict(after_command=at,ear=int(actions[at-1,7]),
                        native_lift_mm=1000*float(host['qpos'][at-1,2]),
                        chrome_lift_mm=1000*float(actions[at-1,6]),
                        native_next=str(host['phase'][at]),chrome_next=str(phases[at]))
        # Separate live encoders need not agree. Report any resulting divergence.
        delta=float(np.max(np.abs(host['ctrl']-actions[:,:6]))) if same else ''
    same_z=same_feedback(play,sample,actions)
    left,right=web['earbuds']
    ear_flags=[[x['ok'] for x in row['earbuds']] for row in rows]
    assert all(r['ok']==(all(flags) and not r['timeout']) for r,flags in zip(rows,ear_flags))
    return dict(seed=seed,release=int(ref['ok']),native=int(cpu['ok']),chrome=int(web['ok']),
                release_commands=ref['steps']//10,native_commands=cpu['steps']//10,
                chrome_commands=web['steps']//10,chrome_reads=sample['reads'],
                left=left['reason'],right=right['reason'],
                left_attempts=left['retries'],right_attempts=right['retries'],
                release_native_both_flags=int(ear_flags[0]==ear_flags[1]),
                release_chrome_both_flags=int(ear_flags[0]==ear_flags[2]),
                native_chrome_both_flags=int(ear_flags[1]==ear_flags[2]),
                chrome_timeout=int(web['timeout']),matching_schedule=int(same),max_eye=obs,
                max_control_same_feedback=same_z,max_control_live_matched_schedule=delta,
                native_ctrl_sha256=cpu['commands_sha256'],
                chrome_ctrl_sha256=hashlib.sha256(actions[:,:6].tobytes()).hexdigest())


def summary(rows):
    def changed(a,b):return [x['seed'] for x in rows if x[a]!=x[b]]
    return dict(n=len(rows),passes={k:sum(x[k] for x in rows) for k in ('release','native','chrome')},
        commands={k:sum(x[k+'_commands'] for x in rows) for k in ('release','native','chrome')},
        chrome_reads=sum(x['chrome_reads'] for x in rows),
        chrome_timeouts=sum(x['chrome_timeout'] for x in rows),
        chrome_per_bud=dict(Counter(x[k] for x in rows for k in ('left','right'))),
        max_abs_initial_pose=max(x['max_eye'] for x in rows),
        same_feedback_max_abs_target=max(x['max_control_same_feedback'] for x in rows),
        matched_native_chrome_schedules=sum(x['matching_schedule'] for x in rows),
        matched_ear_flags={pair:sum(x[pair+'_both_flags'] for x in rows)
                           for pair in ('release_native','release_chrome','native_chrome')},
        max_control_live_matched_schedule=max((x['max_control_live_matched_schedule']
            for x in rows if x['matching_schedule']),default=None),
        changed_native=changed('release','native'),changed_chrome=changed('release','chrome'),
        changed_command_count_native=changed('release_commands','native_commands'),
        changed_command_count_chrome=changed('release_commands','chrome_commands'))


def demo(root,native,browser):
    pairs={}
    with np.load(root/'results/demo/499/3.npz',allow_pickle=False) as reference:
        with np.load(native/'3.npz',allow_pickle=False) as host:
            assert np.array_equal(reference['eye'],host['eye'])
            assert np.array_equal(reference['phase'],host['phase'])
            actions=np.fromfile(browser/'3.bin',dtype='<f8').reshape(-1,9)
            u=reference['ctrl']
            for k,v in [('native',host['ctrl']), ('chrome',actions[:,:6])]:
                if v.shape==u.shape:
                    pairs[k+'_max_abs_target_vs_saved_demo']=float(np.max(np.abs(u-v)))
                    pairs[k+'_max_abs_probe_lift_vs_saved_demo']=float(np.max(np.abs(u[:,2]-v[:,2])))
            assert u.shape==(2396,6)
    return pairs


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    for name in ('project','native','browser','out'):
        cli.add_argument(name,type=Path)
    cli.add_argument('--subset',help='Comma-separated seeds to check before a full sweep')
    args=cli.parse_args()
    if not __debug__:
        raise ValueError('Run with Python assertions enabled.')
    assert sys.version_info[:2]==(3,11) and np.__version__=='2.3.3'
    root,manifest,records=original(args.project)
    play=run_path(str(root/'policy499.py'))['play']
    trials=[]
    totals={'native':load(args.native/'host.json'),'physics':'MuJoCo 3.2.7',
            'upstream':'yuefengw/airpods-499b@525fd4095e6bbc0e6113a6e412b72bb547ff8050',
            'frozen_sha256':FILES['locked.json'],
            'policy_sha256':manifest['files']['policy499.py']}
    splits={'subset':[int(i) for i in args.subset.split(',')]} if args.subset else {
        k:range(v[0],v[0]+v[1]) for k,v in manifest.items() if k in ('demo','test','stress')}
    versions=set()
    branches={}
    for suite,seeds in splits.items():
        rows=[]
        for seed in seeds:
            versions.add(load(args.browser/f'{seed}.json')['chrome'])
            rows.append(compare(play,records,args.native,args.browser,seed,branches))
        trials.extend(rows)
        totals[suite]=summary(rows)
        print(suite,totals[suite]['passes'],totals[suite]['same_feedback_max_abs_target'],flush=True)
    if 'demo' in totals:
        totals['demo'].update(demo(root,args.native,args.browser))
    totals['first_probe_divergence']=branches
    totals['chrome']=sorted(versions)
    args.out.mkdir(exist_ok=True,parents=True)
    out=args.out/'trials.csv'
    with out.open('w',newline='') as file:
        writer=csv.DictWriter(file,fieldnames=list(trials[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(trials)
    totals['sha256']=hashlib.sha256(out.read_bytes()).hexdigest()
    (args.out/'checks.json').write_text(json.dumps(totals,indent=2)+'\n')


if __name__=='__main__':
    main()
