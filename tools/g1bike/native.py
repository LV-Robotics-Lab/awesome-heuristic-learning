"""Test pinned, published controller code on the published course in simulation time."""
import argparse
import ast
import csv
import hashlib
import importlib.util
import json
import math
import sys
from contextlib import chdir, redirect_stdout
from pathlib import Path
from types import SimpleNamespace

import mujoco as mj
import numpy as np


def plain(value):
    return value.tolist() if hasattr(value, 'tolist') else float(value)


def module(source):
    # The ride harness imports the lab's orchestration code. Load only its
    # published literals and setup/summary functions. No external model calls.
    src = source/'code/src'
    sys.path.insert(0,str(src))
    from thinking_faster import env
    namespace = dict(Conditions=env.Conditions, Shove=env.Shove, ROOT=source, PROMPT=None)
    for script, names in (
        ('arm1', 'COURSE TASKS'),
        ('arm2','SHOVE BACKPACK FRICTION SETUPS'),
        ('ride_server','conditions_from'),
        ('arm2_server','conditions_for result_line'),
        ('evaluate','SHOVES SHOVE_AT BACKPACKS FRICTIONS tests final_tests'),
    ):
        path = src/'thinking_faster'/(script+'.py')
        tree = ast.parse(path.read_text())
        wanted = set(names.split())
        def keep(node):
            if isinstance(node,ast.Assign) and len(node.targets)==1:
                return getattr(node.targets[0],'id',None) in wanted
            return isinstance(node,ast.FunctionDef) and node.name in wanted
        tree.body = [v for v in tree.body if keep(v)]
        exec(compile(tree,str(path),'exec'),namespace)
        assert wanted <= namespace.keys()
        if script == 'arm1':
            namespace['arm1'] = SimpleNamespace(TASKS=namespace['TASKS'])
    namespace['env'] = env
    return SimpleNamespace(**namespace)


def controllers(root):
    with (root/'data/results.csv').open(newline='') as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 672 and not any(int(r['late_steps']) for r in rows)
    return [r for r in rows if r['run'].startswith('solid-')]


def fresh(folder):
    # Match controller_host.py. Each ride starts without state from earlier calls.
    for file in folder.glob('*.py'):
        sys.modules.pop(file.stem, None)
    spec=importlib.util.spec_from_file_location('controller',folder/'controller.py')
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def run(sim,root,r,record):
    path=root/'controllers'/r['run']/'code'
    trials = {n:cfg for n,_,_,cfg in sim.final_tests()}
    ride=sim.env.Ride(sim.conditions_for(r['setup'],**trials[r['ride']]))
    sys.path.insert(0,str(path))
    h=hashlib.sha256()
    gates=[]
    with chdir(path),redirect_stdout(sys.stderr):
        mod=fresh(path)
        state=ride.observe()
        while not ride.outcome.done:
            obs=json.loads(json.dumps(state,default=plain,allow_nan=False))
            reply=mod.control(obs) or {}
            cmd=json.loads(json.dumps({'targets':reply.get('targets') or {},'throttle':reply.get('throttle')},
                                       default=plain,allow_nan=False))
            assert set(cmd['targets'])<=set(ride.joints) and all(map(math.isfinite,cmd['targets'].values()))
            state=ride.step(cmd['targets'] or None,cmd['throttle'])
            if state['gates_passed']>len(gates):
                gates.append(ride.steps)
            h.update(np.asarray(ride.data.qpos,dtype='<f8').tobytes())
            if record is not None:
                record.write(json.dumps([obs,cmd,ride.data.qpos,ride.data.qvel,ride.data.ctrl],
                                        default=plain,allow_nan=False,separators=(',',':'))+'\n')
    del sys.path[0]
    return dict(run=r['run'],test=r['ride'],passed=ride.outcome.reached,steps=ride.steps,
                result=sim.result_line(ride),gates=gates,hit=ride.outcome.hit_post,
                published=r['result'],qpos=h.hexdigest())


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--run',action='append')
    parser.add_argument('--test',action='append')
    parser.add_argument('--capture',type=Path)
    args=parser.parse_args()
    assert mj.__version__=='3.16.0'
    root=args.root.resolve()
    sim=module(root)
    rows=[r for r in controllers(root) if (not args.run or r['run'] in args.run)
          and (not args.test or r['ride'] in args.test)]
    assert rows
    if args.capture:args.capture.mkdir(exist_ok=True,parents=True)
    checked=0
    with args.output.open('w') as out:
        for i,r in enumerate(rows,1):
            trace=(args.capture/(r['run']+'_'+r['ride']+'.jsonl')).open('w') if args.capture else None
            try: v=run(sim,root,r,trace)
            finally:
                if trace:trace.close()
            checked+=v['published']==v['result']
            print(i,r['run'],r['ride'],v['result'],v['published'],checked,flush=True)
            print(json.dumps(v,allow_nan=False,separators=(',',':')),file=out,flush=True)
