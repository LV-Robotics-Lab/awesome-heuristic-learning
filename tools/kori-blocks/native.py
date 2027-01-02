"""Prepare IPC tower facts and run unmodified tower.py on original PDDL."""
from hashlib import sha256
from pathlib import Path
import csv
import io
import json
import re
import subprocess
import sys
import tarfile

work=Path(sys.argv[1]).resolve()
base=Path(__file__).resolve().parents[2]/'docs/lab/kori-blocks'
revision='cf19edf7c53d1540ddbb396c642595e0926ee552'
prefix=f'pddl-instances-{revision}/ipc-2000/domains/blocks-strips-typed/instances/'
source=(base/'tower.py.txt').read_bytes()
assert sha256(source).hexdigest()=='9ea93f8f96c4aa20bc6af1883801fd5a1f4a1be62257073e5c5c8c0c90106857'
(work/'tower.py').write_bytes(source)
(work/'pddl').mkdir(exist_ok=True)
scores=list(csv.DictReader(io.StringIO((base/'scores.csv').read_text())))
ids=sorted({int(r['id']) for r in scores})
assert len(ids)==88 and len(scores)==528
cases={}
with tarfile.open(work/'pddl.tar.gz') as archive:
    for i in ids:
        name=f'instance-{i}.pddl'
        raw=archive.extractfile(prefix+name).read()
        (work/'pddl'/name).write_bytes(raw)
        a,b=raw.decode().upper().split('(:GOAL')
        names=re.search(r'\(:OBJECTS(.*?)-',a,re.S)[1].split()
        def pairs(text):return re.findall(r'\(ON\s+(\w+)\s+(\w+)\)',text)
        init=dict(pairs(a));goal=dict(pairs(b))
        assert len(goal)+1==len(names) and '(HANDEMPTY)' in a
        assert set(names)-init.keys()==set(re.findall(r'\(ONTABLE\s+(\w+)\)',a))
        assert set(names)-set(init.values())==set(re.findall(r'\(CLEAR\s+(\w+)\)',a))
        cases[i]=dict(names=names,init=init,goal=goal)
data=base/'instances.json'
data.write_text(json.dumps(cases,separators=(',',':'))+'\n')
print(data.name,sha256(data.read_bytes()).hexdigest())
for mode in ('small','evaluate'):
    subprocess.run([sys.executable,'-B','tower.py',mode],cwd=work,check=True)
actual=list(csv.DictReader((work/'evaluate.csv').open()))
assert len(actual)==len(scores)
for r,q in zip(actual,scores):
    assert all(r[k]==q[k] for k in q if k!='cpu_us'),(r,q)
plans={}
n=0
for line in (work/'evaluate.jsonl').read_text().splitlines():
    i,method,actions=json.loads(line)
    case=cases[i];on=dict(case['init']);grab=None
    for a in actions:
        op,b,*rest=a.split()
        assert b in case['names'] and b not in on.values()
        if grab is None:
            assert op==('unstack' if b in on else 'pick-up')
            assert rest==([on[b]] if b in on else [])
            grab=b
            on.pop(b,None)
        else:
            assert grab==b
            if op=='stack':
                t,=rest
                assert t in case['names'] and t!=b and t not in on.values()
                on[b]=t
            else:assert op=='put-down' and not rest
            grab=None
        n+=1
    assert on==case['goal'] and grab is None
    plans[f'{i}:{method}']=actions
assert len(plans)==466
(work/'oracle.json').write_text(json.dumps(plans,separators=(',',':'))+'\n')
print('macro outcomes',len(actual),'witnesses',len(plans),'primitive steps',n)
