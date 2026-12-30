"""Compare independent serial reruns and the author's Linux release."""
import json
from pathlib import Path
import sys


def read(path):
    return {(r['task'],r['index']):r for r in map(json.loads,Path(path).read_text().splitlines())}


native,web=map(read,sys.argv[1:3])
assert native.keys()==web.keys() and len(native)==500
pairs=[(n,web[k]) for k,n in native.items()]
for n,w in pairs:
    assert n['seed']==w['seed']
    assert not w.get('error')
print('task | release | native | wasm | matching RGB streams | command counts | release/wasm agreement')
for task in sorted(set(key for key,i in native)):
    group=[(n,w) for n,w in pairs if n['task']==task]
    print(task, sum(n['published'][0] for n,w in group),sum(n['ok'] for n,w in group),
          sum(w['ok'] for n,w in group),sum(n['reads']==w['reads'] for n,w in group),
          sum(n['frames']==w['frames']==n['published'][3] for n,w in group),
          sum(w['ok']==n['published'][0] for n,w in group))
print('sensor calls',sum(len(w['reads']) for n,w in pairs))
print('command count',sum(w['frames'] for n,w in pairs))
print('failed cases with one-based indices, seed, release/native/wasm lid angles')
for n,w in pairs:
    if not (n['ok'] and w['ok'] and n['published'][0]):
        print(n['task'],n['index']+1,n['seed'],*[round(a,6) for a in (n['published'][2],n['deg'],w['deg'])])
