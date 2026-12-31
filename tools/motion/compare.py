"""Join three independent logs by start, member of the pair and policy."""
import argparse
import csv
import json
import math
import statistics as st
from collections import defaultdict
from pathlib import Path


def read(file):
    for line in file.read_text().splitlines():
        yield json.loads(line)


def published(repo):
    src=repo/'motion/results'
    totals={}
    def add(key,score,**kwargs):
        if key in totals:
            raise ValueError(f'Duplicate published case {key}')
        totals[key]=dict(score=score,**kwargs)

    for path in sorted(src.glob('part-*.jsonl')):
        for item in read(path):
            k=str(item['i'])
            if 'twins' in item:
                for i,trial in enumerate(item['twins']):
                    for m,score in trial['score'].items():
                        add((k,i,m),score,estimate=trial['forecast'][m],positions=trial['trajectory'])
            elif 'degrees' in item['score']:
                # Only the 48 stationary photo trials have a goal and no rail.
                add((k,0,'jepa'),item['score'])
    for m in ('forward','template','direct','fixed'):
        for item in read(repo/f'goal_jepa/results/{m}.jsonl'):
            add(('g'+str(item['index']),0,m),item['score'],choices=item['commands'])
    for file in sorted((repo/'goal_jepa/confirmation').glob('part-*.jsonl')):
        for item in read(file):
            for m in ('adaptive','full','softmax'):
                trial=item[m]
                add(('c'+str(item['index']),0,m),trial['score'],choices=[row[:2] for row in trial['history']])
    return totals


def lookup(file):
    rows={}
    for entry in read(file):
        key=(entry['key'],entry['twin'],entry['method'])
        if key in rows:
            raise ValueError(f'{file} repeated {key}')
        rows[key]=entry
    return rows


def compare(source,native,chrome,output,progress=False):
    author=published(source)
    a,b=lookup(native),lookup(chrome)
    manifest=json.loads((Path(__file__).resolve().parents[2]/'docs/lab/motion/start/files.json').read_text())
    starts=set(manifest)-{'mesh'}
    assert len(starts)==408 and set(k for k,i,m in author)==starts
    assert len(author)==1968, len(author)
    assert a.keys()<=author.keys() and b.keys()<=author.keys()
    if not progress:
        assert a.keys()==b.keys()==author.keys(),(len(a),len(b))
    results=[]
    display=defaultdict(list)
    for key,pub in author.items():
        if key not in a or key not in b:
            continue
        k,twin,method=key
        meta=manifest[k]
        n,w=a[key],b[key]
        ps,ns,ws=(r['score'] for r in (pub,n,w))
        assert n['photo']==w['photo']==meta['photo']
        assert len(w['cameras'])==sum(ws['frames']) and len(n['cameras'])==sum(ns['frames'])
        policy=meta['kind'] if meta['kind'] in ('photo','goal','check') else 'moving'
        name=policy+' / '+method
        row={'kind':meta['kind'],'layout':k,'pair':twin,'revision':method,'order':meta['order'],
            'recovery':int(meta['task']=='jepa_perturbation'),
            'published':int(ps['success']),'native':int(ns['success']),'chrome':int(ws['success']),
            'mm_published':round(ps['mm'],5),'mm_native':round(ns['mm'],5),'mm_chrome':round(ws['mm'],5),
            'steps_published':ps['steps'],'steps_native':ns['steps'],'steps_chrome':ws['steps'],
            'frames_native':len(n['cameras']),'frames_chrome':len(w['cameras']),
            'camera_sequence_equal':int([i for i,t in n['cameras']]==[i for i,t in w['cameras']]),
            'choice_sequence_equal':'','truth_mm':'','published_forecast_mm':'','forecast_mm':'','forecast_delta_mm':'',
            'slots_chrome':' '.join('JEPA'[x]+str(j+1) for x,j in w['choices']),
            'arm_sha256_native':n['targets']}
        if 'positions' in n:
            assert n['sensor']==w['sensor'] and n['hit']==w['hit']
            assert len(n['positions'])==len(w['positions'])==4
            dp=max(abs(x-y) for x,y in zip(n['positions'],w['positions'],strict=True))
            df=abs(w['estimate']-n['estimate'])
            assert max(dp,df)<1e-9,(key,dp,df)
            row.update(truth_mm=round(n['positions'][3],7),published_forecast_mm=round(pub['estimate'],7),
                       forecast_mm=round(w['estimate'],7),forecast_delta_mm=f'{df:.3e}')
        if 'choices' in pub and method!='fixed':
            row['choice_sequence_equal']=int(n['choices']==w['choices'])
        if policy=='check':
            assert n['checks'] and w['checks']
            assert all(math.isfinite(s) for v in w['checks'] for s in v)
        results.append(row)
        display[name].append(row)
    for name,subset in sorted(display.items()):
        print(name,len(subset),'success',*(sum(v[k] for v in subset) for k in ('published','native','chrome')),
              'native/browser changes',sum(v['native']!=v['chrome'] for v in subset),
              'mean seconds',*(round(st.mean(r['steps_'+k] for r in subset)*.002,4) for k in ('published','native','chrome')))
    if progress:
        print(len(results),'of',len(author))
        return
    assert len(results)==1968
    with output.open('w',newline='') as fp:
        writer=csv.DictWriter(fp,fieldnames=results[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(results)
    print('Total browser steps',sum(r['steps_chrome'] for r in results))
    print('Largest forecast difference',max(float(r['forecast_delta_mm'] or 0) for r in results))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('native',type=Path)
    p.add_argument('chrome',type=Path)
    p.add_argument('--out',type=Path,default=Path(__file__).with_name('results.csv'))
    p.add_argument('--progress',action='store_true')
    x=p.parse_args()
    compare(x.source,x.native,x.chrome,x.out,x.progress)
