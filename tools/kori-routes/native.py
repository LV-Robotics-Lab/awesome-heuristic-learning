"""Run the unmodified C++ benchmarks, audit printed paths and write a temporary oracle."""
from collections import Counter
import csv
from hashlib import sha256
import json
from math import hypot
import os
from pathlib import Path
import subprocess
import sys

work=Path(sys.argv[1]).resolve()
lab=Path(__file__).resolve().parents[2]/'docs/lab/kori-routes'
data=json.loads((lab/'instances.json').read_text())
results={}
for task,pin in [('cvrp','57a40f1d0efaa45696e0b27a7811a3ea49ba98bef2e21d0a56abd774ebeccb5a'),('tsp','ab5211609070eca5cb9ec56eb49753338532cec166ec4556034dd7c38b525068')]:
    path=lab/(task+'.cpp.txt')
    assert sha256(path.read_bytes()).hexdigest()==pin
    compiler=os.environ.get('CXX','clang++')
    subprocess.run([compiler,'-x','c++','-std=c++17','-O3',str(path),'-o',str(work/task)],check=True)
    rows=list(csv.DictReader((lab/(task+'.csv')).open()))
    counts=Counter()
    for i,r in enumerate(rows):
        name=r['name']
        case=data[task][name]
        points=case['points']
        fleet,capacity=case['fleet'],case['capacity']
        tsp=task=='tsp'
        n=len(points)-int(not tsp)
        budget=240 if tsp else 6000
        header=str(n) if tsp else f'{n} {fleet} {capacity}'
        text=header+'\n'+''.join(' '.join(map(str,line))+'\n' for line in points)
        output=subprocess.check_output([str(work/task),r['mode'],r['seed'],str(budget)],input=text,encoding='ascii').splitlines()
        fields=list(map(int,output[0].split()[:-1]))
        keys=['cost','count','used'] if tsp else ['cost','first','attempts','legal','used']
        assert fields[-1]==int(r['used'])==budget*n*n
        routes=[list(map(int,a.split())) for a in output[1:]]
        assert len(routes)==fleet and all(routes)
        assert sorted(v for route in routes for v in route)==list(range(int(not tsp),len(points)))
        distance=0
        for route in routes:
            if not tsp:
                assert sum(points[x][2] for x in route)<=capacity
            pathnodes=route+[route[0]] if tsp else [0]+route+[0]
            for a,b in zip(pathnodes,pathnodes[1:]):
                distance+=int(hypot(points[a][0]-points[b][0],points[a][1]-points[b][1])+.5)
        assert distance==fields[0] and fields[0]>=int(r['optimum'])
        key=':'.join([task,name,r['mode'],r['seed']])
        results[key]=dict(fields=fields,routes=routes)
        counts['cost']+=int(fields[0]==int(r['cost']))
        counts['all']+=int(fields==[int(r[k]) for k in keys])
        counts['optimum'+r['mode']]+=int(fields[0]==int(r['optimum']))
        if i%40==0 or i==len(rows)-1:
            print(task,i+1,dict(counts),flush=True)
    (work/'native.json').write_text(json.dumps(results,separators=(',',':'))+'\n')
