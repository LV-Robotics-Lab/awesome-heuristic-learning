"""Compare all published starts separately from the two development cases."""
from archive import DOCS,REV,POLICY_HASH,FIRST_HASH,ARCHIVE_HASH,digest
from pathlib import Path
from statistics import fmean
import json,csv,argparse,sys,platform,re
import numpy as np
import PIL,mujoco

def read(p):
    return json.loads(Path(p).read_text())

def stats(d):
    r=d['result']
    return dict(success=r['success'],reason=r['reason'],score=r['score'],ticks=d['tick'],dots=d['ink'])

def development(d):
    glyph=d['result']['glyphs'][0]
    assert glyph['char']=='G'
    return dict(**stats(d),precision=glyph['precision'],recall=glyph['recall'])

def change(before,after):
    a=np.fromfile(before,dtype='<f8').reshape(-1,23)
    b=np.fromfile(after,dtype='<f8').reshape(-1,23)
    n=min(len(a),len(b))
    diff=np.abs(b[:n]-a[:n])
    tick=int(np.flatnonzero((diff>0).any(axis=1))[0])
    k=int(np.argmax(diff[tick]))
    count=int((diff[tick]>0).sum())
    return dict(tick=tick,seconds=tick*.01,changed=count,joint=k+1,first=a[tick,k],
                final=b[tick,k],maxDeltaRad=diff[tick,k])

def trace(directory,seed,d):
    record=read(directory/f'{seed}.calls.json')
    assert record['result']==d['result']
    assert record['frames']==d['steps']-100
    assert record['ink']==d['ink']
    return dict(events=record['idx'],steps=record['frames'],dots=record['ink'])

def summarize(work,base,path):
    groups=read(work/'targets.json')
    first={r['seeds'][0] for r in groups.values()}
    table=list(csv.DictReader((work/'evidence/trials.csv').open()))
    assert len(table)==len({int(r['seed']) for r in table})==140
    assert len(groups)==len(first)==12
    browser=base/'browser'
    versions=dict(native=dict(python=platform.python_version(),numpy=np.__version__,pillow=PIL.__version__,mujoco=mujoco.__version__),
                  browser=read(browser/'version.json'))
    rows=[]
    for r in table:
        k=int(r['seed'])
        mode='compare' if k in first else 'full'
        b=read(browser/f'{k}.{mode}.json')
        assert b['seed']==k and b['name']==r['name'] and k in groups[r['name']]['seeds']
        sampled=[float(r[c]) for c in ('x','y','yaw','mass','hand_mu','table_mu','paper_mu')]
        params=[*b['pose'],*(b['params'][a] for a in ('mass','hand_mu','table_mu','paper_mu'))]
        assert np.max(np.abs(np.array(params)-sampled))<1e-12
        ref=dict(success=r['success']=='True',reason=r['reason'],score=float(r['score']),
                 ticks=round(float(r['time_s'])*100),dots=int(r['nib_steps']))
        row=dict(name=b['name'],seed=k,author=ref,chrome=stats(b))
        if mode=='compare':
            native=read(base/'native'/f'{k}.json')
            assert native['name']==r['name'] and native['seed']==k
            row['native']=stats(native)
            row['traced']=trace(browser,k,b)
            row['maxJointCommandDeltaRad']=b['diagnostics']['commands']
        rows.append(row)
    subset=[r for r in rows if 'native' in r]
    assert len(subset)==12
    paired=[]
    for seed in (810701,810704):
        comparison=dict(seed=seed)
        for k,sub,ext in [('native','native','json'),('chrome','browser','compare.json')]:
            dirs=[base/v/sub for v in ('early','revised')]
            runs=[read(d/f'{seed}.{ext}') for d in dirs]
            assert [r['name'] for r in runs]==['early','revised']
            assert runs[0]['pose']==runs[1]['pose'] and runs[0]['params']==runs[1]['params']
            comparison[k]=[development(x) for x in runs]
            comparison[k+'Change']=change(*(d/f'{seed}.commands' for d in dirs))
            if k=='chrome':
                comparison['traced']=[trace(d,seed,r) for d,r in zip(dirs,runs)]
        def author(f):
            entry=next(r.split() for r in (work/f).read_text().splitlines() if r.startswith(f'phrase {seed} '))
            return dict(reason=entry[2],score=float(entry[3]))
        comparison['author']=[author(f) for f in ('round1/new.log','retest.log')]
        paired.append(comparison)
    summary=dict(n=len(rows),authorPassed=sum(r['author']['success'] for r in rows),
        browserPassed=sum(r['chrome']['success'] for r in rows),
        different=[r['seed'] for r in rows if r['author']['success']!=r['chrome']['success']],
        meanAuthor=fmean(r['author']['score'] for r in rows),meanChrome=fmean(r['chrome']['score'] for r in rows),
        meanAbsoluteError=fmean(abs(r['author']['score']-r['chrome']['score']) for r in rows),
        largestReportedDelta=max(abs(r['author']['score']-r['chrome']['score']) for r in rows),
        nativeSample=len(subset),nativePassed=sum(r['native']['success'] for r in subset),
        maxDelta=max(abs(r['native']['score']-r['chrome']['score']) for r in subset),
        maxReportedNativeDelta=max(abs(r['native']['score']-r['author']['score']) for r in subset),
        traces=len(subset),tracedSteps=sum(r['traced']['steps'] for r in subset),
        tracedDots=sum(r['traced']['dots'] for r in subset),tracedEvents=sum(r['traced']['events'] for r in subset))
    result=dict(revision=REV,archiveSHA256=ARCHIVE_HASH,policySHA256=POLICY_HASH,
                earlierPolicySHA256=FIRST_HASH,versions=versions,summary=summary,
                paired=paired,rows=rows)
    path.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False,indent=2)+'\n')
    print(json.dumps(summary,indent=2))
    for r in paired:
        print(r['seed'],r['nativeChange'],r['chromeChange'])
        for k in ('author','native','chrome'):
            print(k,[(round(d['score'],3),d['reason'],round(d.get('precision',0),3)) for d in r[k]])

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('work',type=Path)
    p.add_argument('audit',type=Path)
    p.add_argument('--out',type=Path,default=DOCS/'pairs.json')
    o=p.parse_args()
    summarize(o.work,o.audit,o.out)
