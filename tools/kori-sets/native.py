"""Run all published configs with either CPU time or browser-matched stopping."""
import csv
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from data import parse,unpack,root,lab

def run(work,fixed):
    work.mkdir(exist_ok=True)
    os.chdir(work)
    if fixed:
        browser=json.loads(Path('browser.json').read_text())
        bykey={(r['task'],r['id'],r['mode'],r['seed']):r for r in browser['rows']}
    registry=json.loads((lab/'problems.json').read_text())
    compiler=os.environ.get('CXX','clang++')
    rows=[]
    for task in ('cover','cut'):
        start,ms=(95,60) if task=='cover' else (141,70)
        shutil.copyfile(lab/(task+'.cpp.txt'),'original.cpp')
        subprocess.run([compiler,'-std=c++17','-O3','-ffp-contract=off','-I.',f'-DSTART_LINE={start}',
                       str(root/'aligned.cpp') if fixed else 'original.cpp','-o','evaluate'],check=True)
        group=list(csv.DictReader((lab/(task+'.csv')).open()))
        for name,problem in registry[task].items():
            blob=(lab/'input'/(name+'.bin')).read_bytes()
            assert sha256(blob).hexdigest()==problem['sha256']
            v=unpack(task,blob)
            payload=' '.join(map(str,v))+'\n'
            score=parse(task,v)
            print(task,name,flush=True)
            for config in group:
                if config['name']!=name:continue
                mode,seed=int(config['mode']),int(config['seed'])
                checks=bykey[task,name,mode,seed]['threshold'] if fixed else 0
                out=subprocess.run(['./evaluate',str(mode),str(seed),str(ms)],check=True,env={**os.environ,'CHECKS':str(checks)},
                                   text=True,input=payload,stdout=subprocess.PIPE).stdout
                values,solution=out.strip().splitlines()
                fields=values.split()
                actual=float(fields.pop(1 if task=='cover' else 3))
                value=score(solution)
                assert int(fields[0])==value
                rows.append(dict(task=task,id=name,mode=mode,seed=seed,ms=actual,metrics=list(map(int,fields)),solution=solution.strip()))
    assert len(rows)==564
    Path('fixed.json' if fixed else 'cpu.json').write_text(json.dumps(rows))
if __name__=='__main__':run(Path(sys.argv[1]).resolve(), '--fixed' in sys.argv)
