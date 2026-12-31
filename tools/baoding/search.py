"""Run the pinned beam search against the gallery's MuJoCo Wasm backend, serially."""
import argparse
import contextlib
import json
from contextlib import chdir
from pathlib import Path
import subprocess
import sys
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
from native import SRC, verify, HERE
from pack import OUT


def main(root, seed, width, output):
    verify(root)
    sys.path.insert(0,str(root))
    import scripts.plan_baoding as planner

    with subprocess.Popen(['node', str(HERE/'search.mjs'),str(root)],
                          text=True, stdin=subprocess.PIPE,stdout=subprocess.PIPE) as process:
        def ask(op, data=None):
            body=json.dumps(dict(op=op,data=data),allow_nan=False,separators=(',',':'))
            process.stdin.write(body+'\n')
            process.stdin.flush()
            response=process.stdout.readline()
            if not response:
                raise RuntimeError('Simulation did not return a state')
            return json.loads(response)

        class Backend(planner.Simulator):
            """Keep the original candidate generation and rollout cost function."""
            def __init__(self, config):
                super().__init__(config)
                info=ask('cold')
                assert info['tips']==self.tips
                self.data=SimpleNamespace(ctrl=np.array(info['ctrl']), qpos=np.empty(22),
                    qvel=np.zeros(34), geom_xpos=np.zeros((73,3)), xpos=np.zeros((26,3)))

            def snapshot(self):
                return ask('capture')

            def step(self):
                answer=ask('step',self.data.ctrl.tolist())
                if answer is None:
                    return False
                d=self.data
                d.qpos[:]=answer['q']
                d.qvel[22:]=answer['v']
                d.xpos[24:]=np.array(answer['p']).reshape((2,3))
                d.geom_xpos[self.tips]=answer['tips']
                # The upstream rollout reads only min(contact.dist) when
                # counting penetration. This is the final substep's minimum.
                d.ncon=int(answer['depth']<0)
                d.contact=SimpleNamespace(dist=[answer['depth']])
                return True

        def restore(m,d,state,bits):
            assert bits==planner.SPEC
            ask('restore',state)

        def replay(policy, cancelled):
            data=ask('replay',policy.targets.tolist())
            print('Full replay',data,flush=True)
            return SimpleNamespace(signed_progress_deg=data['degrees'],drop_reason=data['drop'],
                completed_full_laps=int(data['degrees']//360),dropped=bool(data['drop']),
                solver_warnings=data['warning'],cheat_violation=data['inject'],
                joint_limit_violations=data['violations'],stack_pause_steps=data['stack'],
                max_penetration_m=data['mm']*.001)

        class Serial:
            def Pool(self,*args):
                return contextlib.nullcontext(self)

            def map(self,fn,jobs,chunksize=2):
                return list(map(worker.rollout,jobs))

        # Two upstream Simulator instances would alias the same Wasm world.
        # Use one as in a single-threaded search. The beam restores state
        # before each rollout so no branches share a physical trajectory.
        try:
            worker=Backend(planner.FastOrbitPolicy.configuration(40,50))
            with (patch.object(planner,'Simulator',lambda _:worker),
                  patch.object(planner.mujoco,'mj_setState',restore),
                  patch.object(planner,'verify_motion',replay),
                  patch.object(planner.mp,'get_context',lambda _:Serial())):
                plan=planner.search(40,50,seed,1,width,230)
            result=ask('verify',plan['poses'])
            if not result['success']:
                raise RuntimeError(f'Serialized plan failed verification {result}')
            print('Verified',len(plan['poses']),result)
            output.write_text(json.dumps(dict(plan,source=SRC,width=width),separators=(',',':'))+'\n')
        finally:
            process.stdin.close()


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('--out',type=Path,default=OUT/'wasm.json')
    p.add_argument('--seed',type=int,default=79)
    p.add_argument('--width',type=int,default=10)
    a=p.parse_args()
    root, out = a.root.resolve(), a.out.resolve()
    with chdir(root):
        main(root, a.seed, a.width, out)
