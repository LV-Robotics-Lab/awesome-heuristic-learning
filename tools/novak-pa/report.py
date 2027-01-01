"""Compare independent releases of the same 20 start layouts."""
import argparse
import json
from pathlib import Path
import math


def read(path):
    return json.loads(path.read_text())


def trial(r):
    return dict(passed=r['pass'],moves=r['moves'],sim_s=r['sim_s'],vision=r['visual']['pass'],
                physical=r['physics']['pass'],flat=r['flat'],
                missing=[k for k in ('P','A') if k not in r['trace'][-1]['detected']] if r['moves'] else [],
                errors={k:[round(x,4) for x in v] for k,v in r['physics'].get('errors_mm_deg',{}).items()},
                held=[t['held'] for t in r['trace']])


def choice(r,i):
    if i < r['moves']:
        t=r['trace'][i]
        return [t['label'],t['slot'],t['stage']]


def same(a,b):
    if isinstance(a,dict):return a.keys()==b.keys() and all(same(v,b[k]) for k,v in a.items())
    if isinstance(a,list):return len(a)==len(b) and all(same(x,y) for x,y in zip(a,b))
    return a==b or math.isclose(a,b,rel_tol=0.,abs_tol=1e-10)


def compare(args):
    logs = {row['seed']:row for row in map(json.loads,args.author.read_text().splitlines())}
    assert set(logs)==set(range(100,120))
    rows=[]
    for seed in sorted(logs):
        a=read(args.native/f'{seed}.json')['result']
        run=read(args.browser/f'{seed}.json')
        b=run['result']
        assert seed==a['seed']==b['seed']
        assert a['sha256']==b['sha256']==logs[seed]['sha256']
        assert a['kind']==b['kind']==logs[seed]['kind']
        assert same(a['layout'],b['layout']) and same(a['dr'],b['dr'])
        choices=[(i+1,choice(a,i),choice(b,i)) for i in range(max(a['moves'],b['moves']))]
        first=next((entry for entry in choices if entry[1]!=entry[2]),None)
        native=trial(a)
        browser=trial(b)
        for r in native,browser:
            r['pass']=r.pop('passed')
        row=dict(seed=seed,layout=a['kind'],native=native,browser=browser,first=first,
                 author=logs[seed]['pass'],nativeExact=a['physics']==logs[seed]['physics'],
                 steps=run['steps'],samples=run['samples'])
        for lab in ('trace','physics','planner'):
            path=args.browser/f'{seed}.{lab}.json'
            if path.exists():
                d=read(path)
                if lab=='planner':row[lab]=d
                elif lab=='trace':
                    row[lab]=dict(events=d['events'],owners=len(d['owners']),paths=len(d['paths']))
                else:
                    row['commandReplay']={k:v for k,v in d.items() if k!='first'}
        rows.append(row)
    summary=dict(author=sum(r['author'] for r in rows),nativeExact=sum(r['nativeExact'] for r in rows),
                 native=sum(r['native']['pass'] for r in rows),browser=sum(r['browser']['pass'] for r in rows),
                 different=[r['seed'] for r in rows if r['native']['pass']!=r['browser']['pass']],
                 steps=sum(r['steps'] for r in rows))
    print(summary)
    doc=dict(summary=summary,runtime=read(args.browser/'runtime.json'),rows=rows)
    args.output.write_text(json.dumps(doc,indent=2,ensure_ascii=False)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ('author','native','browser','output'):
        p.add_argument(arg,type=Path)
    compare(p.parse_args())
