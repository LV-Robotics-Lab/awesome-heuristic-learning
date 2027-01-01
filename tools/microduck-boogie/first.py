"""First-step native state for the fixed motor and the backlash model."""
import argparse
import json
from pathlib import Path

from native import MODES, upstream


def check(project):
    run=upstream(project)
    snapshots={}
    for mode,(difficulty,blind) in MODES.items():
        for seed in (200000,200001):
            duck=run.Duck(seed,difficulty)
            policy=run.program(project/'boogie.py')
            before=duck.sense()
            observation=before.copy()
            if blind:
                observation[:6]=[0.]*6
            action=policy(observation,0)
            duck.act(action)
            snapshots[f'{seed}.{mode}']={
                'sensors':before,
                'action':action,
                'qpos':duck.d.qpos.tolist(),
                'ctrl':duck.d.ctrl.tolist(),
            }
    return snapshots


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('project',type=Path)
    parser.add_argument('--out',type=Path,default=Path(__file__).with_name('first.json'))
    args=parser.parse_args()
    args.out.write_text(json.dumps(check(args.project),separators=(',',':'))+'\n')
