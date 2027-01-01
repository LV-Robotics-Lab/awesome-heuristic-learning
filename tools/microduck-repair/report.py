"""Compare all published, native and browser exam decisions, including failures."""
from __future__ import annotations
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np

here = Path(__file__).resolve().parent
root = Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
out = Path(sys.argv[2] if len(sys.argv)>2 else 'audit/report').resolve()
out.mkdir(parents=True,exist_ok=True)
audit = root / 'audit'
read = lambda p: json.loads(p.read_bytes())
pins = read(here / 'pins.json')
runtime = read(audit/'chrome/runtime.json')
source = here.parent.parent/'docs/lab/microduck-repair/source.bin'
if source.is_file():
    assert sha256(gzip.decompress(source.read_bytes())).hexdigest() == runtime['source']
rows = []
groups = []
pairs = []
changes=[]
by_skill={}
delta={}
traces=dict(steps=0, frames=0, calls=0, lines=0)
datasets=['published','native','browser']
for env in ['env_0'+str(i) for i in range(1,7)]:
    for job in ['walk','sit_stand','ground_pick']:
        totals = by_skill.setdefault(job, {s: {k:0 for k in datasets} for s in ['frozen','repair']})
        for i,(side,folder) in enumerate([('frozen','frozen_phase1'), ('repair','opus')]):
            slug = f'{env}-{job}-{side}'
            raw = (root/f'release/runs_v2/{env}/{job}/{folder}/0/result.json').read_bytes()
            p = pins[f'{env}/{job}/{side}']
            assert sha256(raw).hexdigest()==p['shaResult']
            record = json.loads(raw)
            native = read(audit/'native'/f'{slug}.json')
            counts = {k:0 for k in datasets}
            assert sorted(x['seed'] for x in record['exam'])==list(range(1000,1010))
            for exam in record['exam']:
                seed = exam['seed']
                native_tests = {r['test_id']:r for r in native[str(seed)]}
                assert len(native_tests)==len(exam['tests'])==(4 if job=='walk' else 1)
                decisions = []
                for published in exam['tests']:
                    test = published['test_id']
                    runner = read(audit/'chrome'/f'{env}-{test}-{seed}.json')
                    assert (runner['env'],runner['job'],runner['test'],runner['seed'])==(env,job,test,seed)
                    chrome = runner['results'][i]
                    assert chrome['steps']==4*chrome['frames']
                    for k in traces: traces[k]+=chrome[k]
                    verdict = dict(zip(datasets,(published,native_tests[test],chrome['verdict'])))
                    row=dict(env=env,skill=job,seed=seed,test=test,version=side,attempt=record.get('locked_try',0))
                    for name,v in verdict.items():
                        assert v['error'] is None and v['seed']==seed and v['test_id']==test
                        row[name+'_pass']=int(v['passed'])
                        row[name+'_seconds']=round(v['end_t'],6)
                        row[name+'_score']=v['score']
                    row.update({k:chrome[k] for k in traces})
                    rows.append(row)
                    d={k:int(v['passed']) for k,v in verdict.items()}
                    decisions.append(d)
                    if len(set(d.values()))>1:
                        changes.append([slug,seed,test,d])
                    if seed==1000:
                        comp=dict(env=env,skill=job,seed=seed,test=test,version=side)
                        with np.load(audit/'native'/f'{slug}-{test}.npz') as a:
                            comp['native_ticks']=len(a['cmd'])
                            comp['browser_ticks']=len(chrome['cmd'])
                            for k,field in [('q','q'),('cmd','cmd'),('gyro','gyro'),('g','proj_gravity'),('volts','bus_V')]:
                                left,right=a[field],np.asarray(chrome[k])
                                n=min(len(left),len(right))
                                assert n and left.shape[1:]==right.shape[1:]
                                comp['max_'+k]=float(np.max(np.abs(left[:n]-right[:n])))
                        pairs.append(comp)
                for k in datasets:
                    good=int(all(d[k] for d in decisions))
                    if k=='published':assert exam['passed']==bool(good)
                    counts[k]+=good
                    totals[side][k]+=good
            assert counts['published']==record['exam_passes']
            groups.append(dict(env=env,skill=job,version=side,seeds=10,**counts))

assert len(rows)==720 and len(groups)==36 and len(pairs)==72
for f,data in [('results',rows),('judgments',groups),('aligned',pairs)]:
    with open(out/(f+'.csv'),'w',encoding='utf-8',newline='') as stream:
        writer=csv.DictWriter(stream,list(data[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(data)
for x,y in [('published','native'),('native','browser'),('published','browser')]:
    d = delta[f'{x}_{y}']={}
    for measure in ['pass','seconds','score']:
        def diff(r):return abs(r[x+'_'+measure]-r[y+'_'+measure])
        r=max(rows,key=diff)
        d[measure]={'max':diff(r),'case':{k:r[k] for k in ['env','skill','version','test','seed']},
                    'differences':sum(diff(s)>0 for s in rows)}
summary=dict(runtime=runtime,episodes=len(rows),passed_seeds_out_of_60=by_skill,
    totals=traces,flips=changes,drift=delta,seed1000={
        'pairs':len(pairs),'length_mismatches':sum(r['native_ticks']!=r['browser_ticks'] for r in pairs),
        'peak_abs_difference':{k:max(r[k] for r in pairs) for k in pairs[0] if k.startswith('max_')}})
print(json.dumps({k:v for k,v in summary.items() if k!='drift'},indent=2))
for k,d in delta.items(): print(k,d['pass']['differences'],d['seconds']['differences'],d['score'])
(out/'verification.json').write_text(json.dumps(summary,indent=2)+'\n')
