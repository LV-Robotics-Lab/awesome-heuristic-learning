"""Independently check the 2,000 resets and first decisions with MuJoCo OpenGL."""
import json
from env.arena import Arena
from eval.benchmark import audit_policy_source,_instantiate_episode_callable
from native import ROOT,check

BODIES=('active_letter_block','rubiks_top','marker','perturb_block','airpod')
def physical(m,task):
    body=m.body(BODIES[task])
    start=int(m.body_geomadr[body.id])
    end=start+int(m.body_geomnum[body.id])
    values=[float(m.body_mass[body.id]),*m.body_inertia[body.id],*m.geom_friction[start:end,0]]
    if task==1:
        idx=m.jnt_dofadr[m.joint('j_cube_top').id]
        values.extend([m.dof_damping[idx],m.dof_frictionloss[idx]])
    return values

def starts():
    report,code=audit_policy_source(ROOT/'policy.py')
    for task in range(5):
        for mode in (0,1):
            env=Arena(task,10000,bool(mode))
            try:
                for seed in range(10000,10200):
                    f=_instantiate_episode_callable(code,report.entrypoint,report.arity)
                    rgb=env.reset(seed=seed).copy()
                    rgb.setflags(write=False)
                    out,s=f(rgb,0,{})
                    d=s[0]
                    plan=[d[0],*d[2],*d[1],d[5]] if d[0]==4 else [d[0],*d[1:3],*d[4:6],d[3]]
                    yield dict(task=task,mode=mode,seed=seed,physical=physical(env.model,task),
                               qpos=env.data.qpos.tolist(),first=out.tolist(),plan=plan)
            finally:env.close()

if __name__=='__main__':
    check()
    for row in starts():print(json.dumps(row,allow_nan=False))
