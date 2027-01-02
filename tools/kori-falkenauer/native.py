"""Run native benchmarks and the official checker on all held-out instances."""
from collections import Counter
import csv
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

root=Path(__file__).resolve().parent
lab=root.parents[1]/'docs/lab/kori-falkenauer'
work=Path(sys.argv[1]).resolve()
os.chdir(work)
browser=json.loads(Path('browser.json').read_text())
rows=browser.pop('rows')
methods=['BFD','pairs','repair']
assert len(rows)==128
for filename,digest in browser['pins'].items():
    assert sha256((lab/filename).read_bytes()).hexdigest()==digest
for filename in ['pack.cpp','repair.hpp']:
    shutil.copyfile(lab/(filename+'.txt'),filename)
for filename in ['cases.py','check.py']:
    shutil.copyfile(root/filename,filename)
for line in (root/'SHA256SUMS').read_text().splitlines():
    digest,name=line.split()
    assert sha256(Path(name).read_bytes()).hexdigest()==digest

def cli(*args,**options):
    return subprocess.run(args,check=True,text=True,**options)

payload=cli(sys.executable,'-B','cases.py','test',capture_output=True).stdout
assert [r['id'] for r in rows]==[line.split()[0] for line in payload.splitlines()]
Path('cutoffs.txt').write_text(''.join(f"{a} {b}\n" for a,b in [r["thresholds"] for r in rows]))
archive=list(csv.DictReader((lab/'packing.csv').open()))
assert [r['id'] for r in rows]==[r['name'] for r in archive]
compiler=os.environ.get('CXX','clang++')
native={}
for label,source in [('fixed',str(root/'aligned.cpp')),('cpu','pack.cpp')]:
    cli(compiler,'-std=c++17','-O3','-I.',source,'-o',label)
    out=cli('./'+label,'85','2',input=payload,capture_output=True).stdout
    native[label]=out
native['browser']=''
for r in rows:
    for method in methods:
        s=r['results'][method.lower()]
        bins=' '.join(','.join(map(str,b))+',' for b in s['bins'])
        native['browser']+=f"{r['id']} {method} {s['count']} {s['attempts']} {s['ms']} {bins}\n"

def parse(text):
    answers={}
    for row in text.splitlines():
        name,method,num,steps,time,*bins=row.split()
        answers[name,method]=[int(num),int(steps),bins]
    assert len(answers)==128*3
    return answers

def by_family(data):
    return {family.upper():{meth:sum(int(r[meth])==int(r['volume']) for r in data if r['name'].startswith(family))
                for meth in methods} for family in 'ut'}

report={**browser,'compiler':cli(compiler,'--version',capture_output=True).stdout.splitlines()[0],
        'files':{p:sha256((root/p).read_bytes()).hexdigest() for p in ('cases.py','check.py','SHA256SUMS')},
        'problems':len(rows),'timing':'85 ms per search, browser monotonic time vs independent CPU time. For aligned checks, replay each browser cutoff in native code.',
        'at_volume_bound_out_of_64':{'published':by_family(archive)}}
for label,text in native.items():
    Path('test.txt').write_text(text)
    Path(label+'.txt').write_text(text)
    print(label,flush=True)
    cli(sys.executable,'-B','check.py','test')
    table=list(csv.DictReader(Path('test.csv').open()))
    assert all(t['volume']==u['volume'] for t,u in zip(table,archive))
    report['at_volume_bound_out_of_64'][label]=by_family(table)
    report[label+'_count_matches_out_of_128']={m:sum(t[m]==u[m] for t,u in zip(table,archive)) for m in methods}
fixed=parse(native['fixed'])
wire=parse(native['browser'])
mismatches=[k for k in wire if wire[k]!=fixed[k]]
print('different ordered outputs',len(mismatches),mismatches[:8])
assert not mismatches
report['matched_ordered_bins_and_attempts']=len(wire)
report['ordered_sha256']=sha256(json.dumps(list(wire.items())).encode()).hexdigest()
report['validated_displays']=sum((Counter(r['stat']) for r in rows),Counter())
report['source_lines']=sorted({x for r in rows for x in r['stops']})
report['rows']=[dict(name=r['id'],positive_deadline_checks=r['thresholds'],
                     counts=[r['results'][k.lower()]['count'] for k in methods],
                     attempts=[r['results'][k]['attempts'] for k in ('pairs','repair')]) for r in rows]
(root/'verified.json').write_text(json.dumps(report,indent=2)+'\n')
