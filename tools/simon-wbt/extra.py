"""Use the same native loop with a 100 ms world-Y force on the torso."""
from pathlib import Path
import sys,json,os,inspect,hashlib
os.environ['CBWBT_TRIAL']='-DNOCLOCK'
sys.path.insert(0,os.environ['SRC'])
from examples import minimal_loop as loop
import numpy as np

T=Path(__file__).resolve().parent
txt=inspect.getsource(loop.main)
needle='data.ctrl[:] = target'
assert txt.count(needle)==1
assert loop.plant.build().body('torso_link').id==16
exec(txt.replace(needle, 'data.xfrc_applied[16,1]=push if 150<=k<155 else 0\n        '+needle),loop.__dict__)
rows={}
for push in [80,-80]:
    loop.push=push
    rows[push]=loop.main()
(T/'push.json').write_text(json.dumps(rows,indent=2)+'\n')
