"""Read actual browser rows and evaluate with the checkout's locked official scorer."""
import json,sys,hashlib
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
from experiment01 import score,revision
import numpy as np
data=sys.stdin.buffer.read()
y=np.frombuffer(data,'<f8').reshape(-1,96)
task=sys.argv[1]
row=score.assess(y,task)
row['task']=task
if task=='long':row=revision.dual(row)
row['sha256']=hashlib.sha256(data).hexdigest()
print(json.dumps(row,allow_nan=False))
