"""Run the released code with a read-only observer after each 20 ms tick."""
import argparse
import gc
import json
import os
from pathlib import Path
import sys

import numpy as np

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from pack import SEEDS


def native(root,out,speed,sensor):
    sys.path.insert(0,str(root))
    from g1nav.scenes import generate, SCENES
    from g1nav.simulation import Simulation
    out.mkdir(exist_ok=True,parents=True)
    for seed in SEEDS:
        for scene in SCENES:
            sim=Simulation(generate(scene,seed),seed=seed,speed=speed,mode=sensor)
            steps=[]
            fn=sim.tracker.step
            command=None
            def observe(*args):
                nonlocal command
                u=fn(*args)
                command=u.copy()
                return u
            sim.tracker.step=observe
            def read(s,t,goal):
                d=s.plant.data
                steps.append(np.concatenate((d.qpos,d.qvel,d.ctrl,command)))
            result=sim.run(read).as_dict()
            key=f"{scene}-{seed}"
            (out/(key+'.json')).write_text(json.dumps(result,allow_nan=False))
            np.array(steps,dtype='<f8').tofile(out/(key+'.f64'))
            print(key,result['status'],result['seconds'],result['peak_pair_n'],flush=True)
            del sim,fn
            gc.collect()


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--speed',type=float,default=.9)
    ap.add_argument('--sensor',choices=['both','lidar','depth'],default='both')
    a=ap.parse_args()
    native(a.source.resolve(),a.out,a.speed,a.sensor)
