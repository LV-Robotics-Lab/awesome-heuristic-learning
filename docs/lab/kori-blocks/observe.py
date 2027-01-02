"""Trace selected events of the original tower benchmark in fresh per-case runs."""
import sys
import json
import contextlib
import io
import csv
from pathlib import Path

def watch(line,state,b=-1,t=-1,value='',work=0):
    # Use real Python frames, including the branch-specific caller of greedy().
    stack=[]
    f=sys._getframe(1)
    while f and f.f_code.co_filename=='tower.py':
        func=f.f_code.co_name
        if not func.startswith('<'):stack.append(func)
        f=f.f_back
    row=dict(line=line,state=state,b=b,t=t,value=str(value),work=work,stack=stack[::-1])
    if line in (126,127):start.append(row)
    else:events.append(row)

def begin(name):
    global events,trial
    trial=0
    events=runs[name]=start.copy()

def attempt():
    global trial
    trial+=1
    return trial

def compile_benchmark():
    original=Path('tower.py').read_text().splitlines()
    after={
        126:"watch(126,s,value=i)",
        127:"watch(127,s,value=opt)",
        46:"if g==0:watch(46,u,value=v)",
        47:"if g==0:watch(47,u,value=v+g)",
        50:"if used<4 or used%100==0:watch(50,u,value=(f,v,len(h)),work=used)",
        59:"if used<4 or used%100==0:watch(59,u,value=used,work=used)",
        61:"if used<=2:watch(61,w,b,t,g+1,used)",
        63:"if used<=2:watch(63,w,b,t,len(h),used)",
        68:"run_index=attempt()",
        70:"if len(p)<2 and run_index==1:watch(70,s,value=len(cand),work=len(p))",
        72:"if len(p)<2 and run_index==1:watch(72,s,b,t,run_index,len(p))",
        78:"if len(p)<2:watch(78,s,b,t,work=len(p))",
        80:"if run_index==1:watch(80,s,b,t,len(p),len(p))",
        84:"watch(84,s,value=[v[1] for v in runs])",
        91:"watch(91,s,b,t,out[-1],len(out)//2)",
        92:"watch(92,s,b,t,out[-1],len(out)//2)",
        93:"watch(93,s,b,t,len(out)//2,len(out)//2)",
        131:"begin(tag)",
        132:"if p is not None:watch(132,s,value=len(p),work=k)",
    }
    before={
        31:"if sys._getframe(1).f_code.co_name=='add' and sys._getframe(1).f_locals['g']==0:watch(31,s,value=a)",
        57:"watch(57,s,value=len(path),work=used)",
        64:"watch(64,u,value=used,work=used)",
        81:"watch(81,s,value=(run_index,len(p)),work=len(p))",
        85:"watch(85,s,value=min(x[1] for x in runs),work=sum(x[1] for x in runs))"
    }
    changed=[]
    for i,line in enumerate(original,1):
        prefix=line[:len(line)-len(line.lstrip())]
        if i in before:changed.append(prefix+before[i])
        if i==79:
            line=line.replace('return None,len(p)','watch(79,s,b,t,len(p),len(p));return None,len(p)')
        if i==73:
            line=line.replace(':b,t=cand[0]',':\n'+prefix+'    b,t=cand[0]\n'+prefix+'    if len(p)<2 and run_index==1:watch(73,s,b,t,work=len(p))')
        changed.append(line)
        if after.get(i):changed.append(prefix+after[i])
    env=dict(__name__='tower',watch=watch,begin=begin,attempt=attempt)
    exec(compile('\n'.join(changed),'tower.py','exec'),env)
    return env

tower=compile_benchmark()
cases=json.loads(Path('instances.json').read_text())
Path('pddl').mkdir(exist_ok=True)

def problem(i):
    case=cases[str(i)]
    names=case['names'];init=case['init']
    def links(rel):return ' '.join(f'(ON {b} {t})' for b,t in rel.items())
    table=' '.join(f'(ONTABLE {b})' for b in names if b not in init)
    clear=' '.join(f'(CLEAR {b})' for b in names if b not in init.values())
    return (f"(define (problem tower-{i}) (:domain BLOCKS) (:objects {' '.join(names)} - block)\n"
            f"(:init (HANDEMPTY) {clear} {table} {links(init)})\n"
            f"(:goal (AND {links(case['goal'])})))\n")

def run(i):
    global start,runs
    start=[];runs={}
    Path(f'pddl/instance-{i}.pddl').write_text(problem(i))
    with contextlib.redirect_stdout(io.StringIO()):
        tower['bench']('measured',[i])
    labels,s=tower['read'](i)
    metrics={}
    for row in csv.DictReader(Path('measured.csv').read_text().splitlines()):
        method=row.pop('name')
        metrics[method]={k:int(v) for k,v in row.items() if k!='cpu_us'}
    return json.dumps(dict(id=i,labels=labels,init=s,runs=runs,metrics=metrics),separators=(',',':'))

