"""Check a complete browser run against the digest-verified paired logs."""
import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import json
from pathlib import Path

from native import records, TASKS


def summary(project, act, logs, include=100):
    if not __debug__:
        raise RuntimeError('Use Python with assertions enabled')
    _, seeds, banks = records(project, act/'sim')
    rows = {}
    versions=set()
    for source in logs:
        for line in source.read_text().splitlines():
            sample=json.loads(line)
            key=(sample['task'],sample['revision'],sample['layout'])
            assert key not in rows and sample['shift']=='heldout'
            rows[key]=sample
            versions.add(sample['chrome'])
    assert len(versions)==1
    keys=[(t,v,i) for t in TASKS for v in ('seed','final') for i in range(1,include+1)]
    assert set(keys)==set(rows), (len(keys),len(rows))
    counts=defaultdict(Counter)
    mismatch=defaultdict(list)
    tests=[]
    for t,v,i in keys:
        trial=rows[t,v,i]
        seed=seeds[t][i-1]
        reference=banks[v][t,seed]
        assert str(seed)==trial['seed']
        assert reference['at']==trial['at'] and reference['push']==trial['push']
        assert len(trial['gains'])==3
        assert max(abs(x-y) for x,y in zip(reference['gains'],trial['gains']))<1e-14
        flags=trial['last10']
        assert len(flags)<=10 and set(flags)<={0,1}
        assert trial['passed']==(not trial['error'] and sum(flags)==10)
        assert trial['shots'] and trial['shots'][0]==[0,'head']
        assert all(n in ('head','Lwrist','Rwrist') for _,n in trial['shots'])
        if t not in ('jepa','push'):
            assert len(trial['shots'])==1
        if not trial['error']:
            assert len(flags)==10 and trial['peak']<=50
            if t=='push':
                assert trial['jump_mm']>=1 and trial['steps']>trial['at']+4
        source_pass=reference['passed']
        match=trial['passed']==source_pass
        if not match:
            mismatch[t,v].append(i)
        light='unit' if seed%5==0 else 'changed'
        for label in ('all',light,t):
            c=counts[v,label]
            c.update(count=1,browser_pass=int(trial['passed']),published_pass=int(source_pass),
                     same_verdict=int(match),same_commands_count=int(reference['steps']==trial['steps']),
                     same_camera_schedule=int(reference['shots']==trial['shots']),
                     browser_only_success=int(trial['passed'] and not source_pass),
                     published_only_success=int(source_pass and not trial['passed']))
        tests.append(dict(task=t,revision=v,layout=i,gain=light,commands=trial['steps'],
            photos=len(trial['shots']),jump_mm=round(trial['jump_mm'],3) if t=='push' else '',
            checks=sum(flags),passed=int(trial['passed']),
            stop=trial['error'].split(' ',1)[0] if trial['error'] else ''))
    metrics={}
    for v in ('seed','final'):
        metrics[v]={label:dict(counts[v,label]) for label in ['all','unit','changed']+TASKS}
        metrics[v]['different_verdicts']={t:mismatch[t,v] for t in TASKS}
    return dict(chrome=versions.pop(),physics='MuJoCo 4.2.0 WASM',renderer='WebGL 2, SwiftShader',
        test='First '+str(include)+' held-out seeds per task, both original and final policies, manifest order',
        program='https://github.com/HHFBM/jepa-hl/tree/090defc19af493f9e28f71e0b68d6b7ea2cd863d',
        reference='Frozen author logs from native MuJoCo 3.3.7. A matching verdict does not imply matching poses.',
        paired=metrics), tests


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('project',type=Path)
    cli.add_argument('act',type=Path)
    cli.add_argument('dir',type=Path,help='Output directory')
    cli.add_argument('logs',type=Path,nargs='+')
    args=cli.parse_args()
    data,rows=summary(args.project,args.act,args.logs)
    args.dir.mkdir(exist_ok=True,parents=True)
    file=args.dir/'paired.csv'
    with file.open('w',encoding='utf-8',newline='') as f:
        output=csv.DictWriter(f, fieldnames=rows[0].keys(), lineterminator='\n')
        output.writeheader()
        output.writerows(rows)
    data['paired_csv_sha256']=hashlib.sha256(file.read_bytes()).hexdigest()
    (args.dir/'checks.json').write_text(json.dumps(data,indent=2)+'\n')
    for revision,report in data['paired'].items():
        print(revision,report['all'])


if __name__=='__main__':
    main()
