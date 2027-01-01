"""One pinned native trajectory, indexed by control tick."""
from pathlib import Path
import sys, json
from native import upstream, MODES
project=Path(sys.argv[1])
run=upstream(project)
mode=sys.argv[2]
seed=int(sys.argv[3])
r,off=MODES[mode]
duck=run.Duck(seed,r)
f=run.program(project/'boogie.py')
rows=[]
for i in range(run.STEPS):
    o=duck.sense()
    if off:o[:6]=[0.]*6
    a=f(o,i)
    duck.act(a)
    rows.append([o,a,duck.d.qpos.tolist(),duck.d.ctrl.tolist()])
    if duck.fallen:break
print(json.dumps({'seed':seed,'mode':mode,'rows':rows,'fell':bool(duck.fallen)},separators=(',',':')))
