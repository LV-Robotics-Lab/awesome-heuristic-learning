"""Run original, hash-verified sim.eval.trial without a process pool."""
import argparse
import importlib
import json
import sys
import time
from pathlib import Path

import mujoco as mj
import numpy as np

from inputs import TASKS, jobs


def run(up, output, mode):
    assert mj.__version__=="4.2.0" and np.__version__=="2.6.0"
    tasks=list(jobs(up,mode))
    start=time.monotonic()
    sys.path.insert(0,str(Path(up).resolve()))
    evaluators={v:importlib.import_module(v+".sim.eval") for v in ("v1","v2")}
    with Path(output).open("x") as file:
        for n,(version,plan,key,layout,record) in enumerate(tasks,1):
            got=evaluators[version].trial((TASKS[key],record["seed"],"JEPA"))
            row=dict(version=version,plan=plan,task=key,layout=layout,actual=got)
            print(json.dumps(row,ensure_ascii=False,separators=(",",":")),file=file,flush=True)
            if mode!="all" or n%50==0 or n==len(tasks) or got["passed"]!=record["passed"]:
                print(n,version,plan,key,layout,got["passed"],got.get("reason",""),round(time.monotonic()-start,2),flush=True)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--mode",choices=["all","first","both"],default="all")
    args=p.parse_args()
    run(args.source,args.output,args.mode)
