"""Assemble the paired 16 mm comparisons after both backends have finished.

No external packages. Input and output directories are deliberately separate.
"""
from __future__ import annotations

import argparse
from collections import Counter
from decimal import Decimal
import json
import math
from pathlib import Path
from statistics import mean, stdev
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
import phase_check as pc

MODES = ('center_blind','height','direction_center','original')
EXTRA = ('blind','direction_zero','fixed36')
FIELDS = ('tick','seconds','turns','outcome','native_turns','native_pass','source')
require = pc.require


def floatsafe(x):
    return round(x, 6)


def source_tag(seed,k,observed):
    if seed in pc.RELEASES['selection']:
        return 'grid'
    return 'observed' if k==observed else 'fixed13' if k==13 else 'new'


def collect(work, name, schedule, fingerprint, sample=False):
    files = sorted((work/name).glob('*.json'))
    identity = None
    results = []
    for path in files:
        chunk = json.loads(path.read_bytes())
        if identity is None:
            identity = chunk['identity']
        require(identity==chunk['identity'] and identity['plan']==fingerprint,path)
        require(identity['sample']==sample and int(path.stem)==len(results),path)
        expected = schedule[len(results):len(results)+identity['batch']]
        require([r[:2] for r in chunk['rows']]==[r[:2] for r in expected],path)
        results.extend(chunk['rows'])
    require(len(results)==len(schedule),f'{name} needs {len(schedule)-len(results)} additional runs')
    return identity,results


def pairs(rows,modes,native):
    # Approximate paired confidence limits use the standard error of within-seed
    # differences. No independence assumption between treatments on one seed.
    def hit(r,k):
        return int(r[k+'_native_pass']) if native else int(r[k+'_outcome']=='Pass')

    def contrast(terms):
        v = [sum(coef*hit(r,k) for coef,k in terms) for r in rows]
        m,err = 100*mean(v),196*stdev(v)/math.sqrt(len(v))
        return {'delta_pp':floatsafe(m),'paired_normal95_pp':[floatsafe(m-err),floatsafe(m+err)]}

    results = {}
    for a,b in pc.PAIRS:
        if not {a,b}<=set(modes):
            continue
        ct = Counter((hit(r,a),hit(r,b)) for r in rows)
        results[a+'_to_'+b]=dict(both=ct[1,1],rescued=ct[0,1],lost=ct[1,0],neither=ct[0,0],
                                   **contrast([(-1,a),(1,b)]))
    results['interaction']=contrast([(1,'original'),(-1,'direction_center'),
                                     (-1,'height'),(1,'center_blind')])
    return results


def summarize(rows,modes):
    summary={}
    for m in modes:
        n = len(rows)
        counts = Counter(r[m+'_outcome'] for r in rows)
        require(set(counts)<={'Pass','Dropped','Fail'},(m,counts))
        different = [r['seed'] for r in rows if int(r[m+'_native_pass'])!=(r[m+'_outcome']=='Pass')]
        seconds = [float(r[m+'_seconds']) for r in rows if r[m+'_outcome']=='Dropped']
        gaps = [abs(Decimal(r[m+'_turns']) - Decimal(r[m+'_native_turns'])) for r in rows]
        summary[m]={'wasm_pass':counts['Pass'],'native_pass':sum(int(r[m+'_native_pass']) for r in rows),
                    'dropped':counts['Dropped'],'other_fail':counts['Fail'],
                    'dropped_before_1s':sum(t<1 for t in seconds),
                    'wasm_dropped_with_at_least_10_displayed_turns':sum(
                        r[m+'_outcome']=='Dropped' and float(r[m+'_turns'])>=10 for r in rows),
                    'same_flag':n-len(different),'different_flag_seeds':different,
                    'same_turns_2dp':gaps.count(0),'max_turns_gap_2dp':float(max(gaps)),
                    'tick_counts':dict(sorted(Counter(r[m+'_tick'] for r in rows).items())),
                    'source':Counter(r[m+'_source'] for r in rows)}
    return dict(n=len(rows),modes=summary,wasm_pairs=pairs(rows,modes,False),
                native_pairs=pairs(rows,modes,True))


def save_csv(path,rows):
    with path.open('w',encoding='utf-8',newline='') as f:
        pc.write_csv(f,rows)


def smoke_rows(work, doc, fingerprint):
    cases=doc['samples']
    _,cpu=collect(work,'sample-native',cases,fingerprint,True)
    _,web=collect(work,'sample-wasm',cases,fingerprint,True)
    checked=[]
    for ref,a,b in zip(cases,cpu,web,strict=True):
        s,k,modes=ref[:3]
        require([f'{a[2]:.2f}',a[3],*b[2:5]]==ref[3:],(s,k,'smoke mismatch'))
        checked.append(dict(seed=s,mode=modes[0],tick=k,native_turns=a[2],native_pass=a[3],
                            wasm_seconds=b[2],wasm_turns=b[3],wasm_outcome=b[4],
                            previous_native_turns=ref[3],previous_native_pass=ref[4],
                            previous_wasm_seconds=ref[5],previous_wasm_turns=ref[6],
                            previous_wasm_outcome=ref[7]))
    return checked


def assemble(repo,work,out):
    tables, _ = pc.audit(repo)
    raw = (work/'plan.json').read_bytes()
    doc = json.loads(raw)
    fingerprint = pc.digest(raw)
    jobs = doc['jobs']
    require(doc['factors']==list(MODES) and doc['center']==pc.CENTER_E2,'model assumptions')
    queue = [[r['seed'],r['tick'],[m for m in r['modes'].split('+') if m in MODES]]
             for r in tables['missing']]
    require([j for j in queue if j[2]]==jobs and len(jobs)==2599,'unexpected worklist')
    native_id,native = collect(work,'native',jobs,fingerprint)
    wasm_id,wasm = collect(work,'wasm',jobs,fingerprint)
    new, records = {},[]
    for job,cpu,node in zip(jobs,native,wasm,strict=True):
        seed,k,names = job
        duration,turns,state,steps,ticks = node[2:]
        require(state in ('Pass','Dropped','Fail') and cpu[3] in (0,1),job)
        require(steps==round(float(duration)*200) and ticks==(steps+3)//4,job)
        require(state=='Dropped' or steps==12000,job)
        require((seed,k) not in new and math.isfinite(cpu[2]),job)
        new[seed,k] = (duration,turns,state,f'{cpu[2]:.2f}',str(cpu[3]))
        records.append(dict(seed=seed,tick=k,modes='+'.join(names),wasm_seconds=duration,wasm_turns=turns,
                            wasm_outcome=state,wasm_steps=steps,wasm_control_writes=ticks,
                            native_turns=cpu[2],native_pass=cpu[3]))
    extra_disagreements=[r for r in records if (r['wasm_outcome']=='Pass')!=bool(r['native_pass'])]
    summary = {'center_xyz_m':pc.CENTER,'noiseless_center_e2':pc.CENTER_E2,
               'native':native_id,'wasm':wasm_id,'upstream':doc['files'],'max_eye_error':doc['max_eye_error'],
               'new':dict(distinct_runs_per_engine=len(jobs),mode_assignments=sum(len(j[2]) for j in jobs),
                          native_steps=12000*len(jobs),wasm_steps=sum(r[5] for r in wasm),
                          native_commands=3000*len(jobs),wasm_commands=sum(r[6] for r in wasm),
                          disagreements=extra_disagreements,
                          same_turns_2dp=sum(f'{a[2]:.2f}'==b[3] for a,b in zip(native,wasm)),
                          max_turns_gap_2dp=float(max(abs(Decimal(f'{a[2]:.2f}')-Decimal(b[3]))
                                                     for a,b in zip(native,wasm))))}
    out.mkdir(exist_ok=True,parents=True)
    save_csv(out/'smoke.csv',smoke_rows(work,doc,fingerprint))
    save_csv(out/'additional.csv',records)
    assigned=Counter()
    for group in ('selection','validation'):
        final=[]
        modes=(*MODES,'fixed13',*(EXTRA if group=='selection' else ()))
        for row in tables[group]:
            seed=row['seed']
            line={f:row[f] for f in ('seed','z_world_m','e2','e3','e4')}
            eye,ticks=doc['plans'][str(seed)]
            require(max(abs(a-b) for a,b in zip(eye[2:5],(row['e2'],row['e3'],row['e4'])))<1e-12,seed)
            for m in modes:
                k = row[m+'_tick']
                require(ticks.get(m,k)==k,(seed,m,k))
                source = source_tag(seed,k,row['original_tick'])
                if source=='new':
                    require(row[m+'_outcome']=='',(m,seed))
                    assigned[seed,k]+=1
                    vals = new[seed,k]
                else:
                    vals = tuple(row[m+'_'+f] for f in FIELDS[1:-1])
                    require(all(x!='' for x in vals),(seed,m,k))
                for field,value in zip(FIELDS,(k,*vals,source),strict=True):
                    line[m+'_'+field]=value
            final.append(line)
        summary[group]=summarize(final,modes)
        save_csv(out/f'factors-{len(final)}.csv',final)
    require(assigned==Counter({(s,k):len(names) for s,k,names in jobs}),'unassigned integrations')
    (out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    for group in ('selection','validation'):
        print(group,[(k,v['native_pass'],v['wasm_pass']) for k,v in summary[group]['modes'].items()])
    print('New integrations per backend',len(jobs),'verdict disagreements',len(extra_disagreements))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo',type=Path,default=Path.cwd())
    parser.add_argument('--work',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    assemble(args.repo,args.work,args.out)
