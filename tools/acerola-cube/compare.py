"""Compare the author's controller and the port on identical inputs and on separate physical trials."""
import json
import pathlib
import platform
import subprocess
import sys
import tempfile

import mujoco
import numpy as np

source=pathlib.Path(sys.argv[1]).resolve()
sys.path.insert(0,str(source))
import evaluate as e

assert mujoco.__version__=='4.1.0'
assert np.__version__=='2.5.5'
cases=[('none',10210),('late',10210),('push1',10210),('push2',10210),('push2',10213)]
upstream=json.loads((source/'results/disturbed.json').read_text())
records=[]
for case,seed in cases:
    records.append(dict(case=case,seed=seed,author=upstream[case][seed-10200]))
original_load=e.load
trace=[]
def capture(path):
    def program(moves):
        engine=original_load(path)(moves)
        hands=next(engine)
        observation=None
        while True:
            trace.append([observation,[hands[0].tolist(),hands[1].reshape(2,20).tolist()]])
            X,A=yield hands
            observation=[X.reshape(-1).tolist(),A.tolist()]
            try:
                hands=engine.send((X,A))
            except StopIteration:
                trace.append([observation,None])
                return
    return program
with tempfile.TemporaryDirectory() as tmp:
    e.load=capture
    for record in records:
        case,seed=record['case'],record['seed']
        record['native']=e.run(*e.jobs(source/'810b.py',case,10000,44)[seed-10200])
        (pathlib.Path(tmp)/(case+str(seed)+'.json')).write_text(json.dumps(trace,separators=(',',':')))
        trace.clear()
        print(record['native'],flush=True)
    result=dict(mujoco=mujoco.__version__,numpy=np.__version__,python=platform.python_version(),
                host=platform.system()+' '+platform.machine(),cases=records)
    spec=pathlib.Path(tmp)/'input.json'
    spec.write_text(json.dumps(result))
    subprocess.run(['node',str(pathlib.Path(__file__).with_name('compare.mjs')),str(spec)],check=True)
