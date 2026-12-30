"""Join source reports, native episodes and browser measurements by seed."""
import argparse
import csv
import json
from pathlib import Path
from statistics import median
from native import BY_SEED,LOG

def table(files,meta=None):
    rows={}
    for path in files:
        with Path(path).open() as f:
            for line in f:
                if not line.strip():continue
                r=json.loads(line)
                if 'seed' not in r:
                    if meta is not None:meta.append(r)
                    continue
                assert r['seed'] not in rows, (path,r['seed'])
                rows[r['seed']]=r
    return rows

def summary(args):
    author=BY_SEED
    ns=[];bs=[]
    native=table(args.native,ns)
    browser=table(args.browser,bs)
    starts=table([args.starts])
    if not args.partial:
        assert set(native)==set(browser)==set(starts)==set(author)
    ids=sorted(set(browser)&set(native)&set(author))
    assert ids and all(k in starts for k in ids)
    assert ns and all(v==ns[0] for v in ns)
    assert bs and all(v['browser']==bs[0]['browser'] for v in bs)
    rows=[]
    for seed in ids:
        a,n,b,s=author[seed],native[seed],browser[seed],starts[seed]
        h=750
        nframes=sum(t-s0+1 for s0,t,_ in n['events'])
        bframes=b['forceCycles']
        assert bframes==24*len(b['events'])
        assert b['forceCalls']==b['solves']
        assert a['max_steps']==h
        assert all(1<=r['steps']<=h for r in [a,n,b])
        assert all(x==24*a['perturb_count'] for x in (a['perturb_frames'],nframes,bframes))
        assert n['success'] or n['steps']==h
        assert b['ok'] or b['steps']==h
        assert b['commands']==b['steps'] and b['solves']==16*b['steps']
        assert b['reads']==3*b['steps'] and b['judges']==b['steps'] and b['ik']==2*b['steps']
        assert any(path.endswith('M.act › det › cv2.minAreaRect') for path in b['paths'])
        err0=max(abs(x-y) for x,y in zip(b['initial'],s['initial'],strict=True))
        err1=max(abs(x-y) for x,y in zip(b['settled'],s['settled'],strict=True))
        assert err0<1e-12 and err1<1e-7,(seed,err0,err1)
        # These are observed yields, not tests inferred from the end state.
        # Both menus put the two cancellation branches on guide lines 9 and 12.
        visited=set(b['seen'])
        assert visited.issubset(range(23 if a['perturb_count'] else 21))
        assert {0,3,15,16,17}.issubset(visited)
        rows.append(dict(seed=seed,split=a['stage'],interventions=a['perturb_count'],
            author_ok=int(a['success']),author_steps=a['steps'],author_slots=''.join(str(int(v)) for v in a['slots_ok']),
            author_force_cycles=a['perturb_frames'],
            native_ok=int(n['success']),native_steps=n['steps'],native_slots=n['slots'],
            native_force_cycles=nframes,native_forces=' / '.join(f'{k} {i}-{j}' for i,j,k in n['events']),
            chrome_ok=int(b['ok']),chrome_steps=b['steps'],chrome_slots=b['slots'],
            chrome_force_cycles=bframes,chrome_force_checks=b['forceCalls'],chrome_forces=' / '.join(f'{k.upper()} {v} {i}-{i+23}' for i,k,v in b['events']),
            max_start_abs=f'{err0:.4g}',max_settled_abs=f'{err1:.4g}',
            commands_checked=b['commands'],camera_reads=b['reads'],solver_steps=b['solves'],
            judge_calls=b['judges'],ik_calls=b['ik'],det_calls=b['detect'],min_area_rect_calls=b['rectangles'],
            trace_events=b['ops'],empty_grip_branch=int(8 in visited),
            wrist_reject_branch=int(11 in visited),
            tested_staging=int(any(k.endswith(' › op') for k in b['paths'])),
            traced_guide_lines=' '.join(str(i+1) for i in sorted(visited))))
    def describe(group):
        f=lambda key:sum(r[key] for r in group)
        totals={k:f(k) for k in ('commands_checked','camera_reads','solver_steps','judge_calls','ik_calls','det_calls','min_area_rect_calls','trace_events')}
        versions={}
        for mode in ('author','native','chrome'):
            failures=[r['seed'] for r in group if not r[mode+'_ok']]
            versions[mode]=dict(passed=f(mode+'_ok'),failed=failures,steps=f(mode+'_steps'),
                slots=sum(r[mode+'_slots'].count('1') for r in group))
        for a,b in (('author','native'),('author','chrome'),('native','chrome')):
            def same(k):return sum(r[a+'_'+k]==r[b+'_'+k] for r in group)
            cycle_differences=[(abs(r[a+'_steps']-r[b+'_steps']),r['seed']) for r in group]
            largest=max((d for d,_ in cycle_differences),default=0)
            versions[a+'_'+b]=dict(same_verdict=same('ok'),same_steps=same('steps'),same_slots=same('slots'),
                median_abs_cycle_difference=median(d for d,_ in cycle_differences) if group else None,
                max_abs_cycle_difference=largest,largest_differences=[i for d,i in cycle_differences if d==largest])
        observed={k:f(k) for k in ('empty_grip_branch','wrist_reject_branch','tested_staging')}
        return dict(trials=len(group),**versions,**totals,episodes_with=observed)
    report={'source':LOG['policy_sha256'],'native':ns[0],'chrome':bs[0]['browser'],
        'initial_max_abs':max(float(r['max_start_abs']) for r in rows),
        'settled_max_abs':max(float(r['max_settled_abs']) for r in rows),
        'clean':describe([r for r in rows if r['split']=='color_clean']),
        'perturbed':describe([r for r in rows if r['split']=='color_perturb']),
        'overall':describe(rows)}
    out=Path(args.out)
    out.mkdir(parents=True,exist_ok=True)
    with (out/'results.csv').open('w',newline='') as fp:
        w=csv.DictWriter(fp,fieldnames=list(rows[0]),lineterminator='\n')
        w.writeheader();w.writerows(rows)
    (out/'verification.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report['overall']))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--browser',nargs='+',required=True)
    p.add_argument('--native',nargs='+',required=True)
    p.add_argument('--starts',required=True)
    p.add_argument('--out',required=True)
    p.add_argument('--partial',action='store_true')
    summary(p.parse_args())
