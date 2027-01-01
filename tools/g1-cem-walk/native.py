"""Run the original Python simulator and expose its per-tick observations for parity checks."""
from pathlib import Path
import argparse
import json
import sys
import numpy as np
import scipy
import mujoco
from prepare import verified, DEMO

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('workspace',type=Path)
args = parser.parse_args()
root = args.workspace.resolve()
source = root/'src'
verified(source,offline=True)
out = root/'audit'
out.mkdir(exist_ok=True)
if (mujoco.__version__,np.__version__,scipy.__version__) != ('3.10.0','2.4.6','1.15.3'):
    raise ValueError('Expected MuJoCo 3.10.0, NumPy 2.4.6 and SciPy 1.15.3')
sys.path.insert(0,str(source/DEMO))
from evaluate import load_frozen,validate_holdout,held_out_states,check
from model import Robot,NOMINAL
from controller import Controller
from baseline import Baseline
from simulation import run

# Do not patch the model, controller, evaluator or mujoco functions. Wrap the
# public callback to read qpos at the next callback and read mjData once more
# at the endpoint. This avoids an extra mj_forward that changes contact timing.
class Monitor:
    def __init__(self,actor):
        self.actor = actor
        self.rows = []
        self.data = None

    def control(self,data,forces):
        if self.rows:
            self.rows[-1][:36] = data.qpos
        self.actor.control(data,forces)
        self.rows.append(np.r_[np.zeros(36),data.ctrl,forces])
        self.data = data

    def save(self,path):
        self.rows[-1][:36] = self.data.qpos
        np.asarray(self.rows,dtype='<f8').tofile(path)


if __name__=='__main__':
    published = json.loads((source/DEMO/'artifacts/evaluation.json').read_text())['trials']
    chosen,identity = load_frozen(source/DEMO/'artifacts/selected.json')
    held = list(held_out_states())
    validate_holdout(held)
    machine = Robot()
    results = []
    for i,start in enumerate((NOMINAL,*held)):
        row = {'initial':start,'result':[]}
        for j,agent in enumerate((Baseline(machine),Controller(machine,chosen['params']))):
            traced = Monitor(agent)
            score,_ = run(machine,traced,start)
            traced.save(out/f'native-{i}-{j}.f64')
            print(start['name'],j,len(traced.rows),score['forward_m'],score['alternating_steps'],check(score),flush=True)
            row['result'].append(dict(passed=check(score),metrics=score,
                                      published_passed=check(published[i]['learned' if j else 'baseline'])))
        results.append(row)
    (out/'baseline.json').write_text(json.dumps(dict(sha=identity,out=results,
        versions=[sys.version.split()[0],np.__version__,scipy.__version__,mujoco.__version__]),allow_nan=False))
