"""Independent source layouts and home-state integration for comparison only."""
import json
import mujoco as mj
import numpy as np
from mj_demo.env_color_jepa import (ColorJepaEnv, build_color_mjcf,
                                    ensure_color_textures, HOME_POS, ik)
from native import BY_SEED, scenario

def canonical_starts():
    ensure_color_textures()
    env=ColorJepaEnv()
    try:
        for seed in sorted(BY_SEED):
            sc=scenario(seed)
            layout=env._sample_blocks(sc,np.random.default_rng(sc.seed))
            m=mj.MjModel.from_xml_string(build_color_mjcf(layout,n_slots=4))
            d=mj.MjData(m)
            for a,prefix in enumerate(('l','r')):
                q=ik(a,*HOME_POS[a])
                d.ctrl[7*a:7*a+7]=q
                for j in range(6):
                    d.joint(f'{prefix}_j{j+1}').qpos[0]=q[j]
                for side in ('l','r'):
                    d.joint(f'{prefix}_finger_{side}').qpos[0]=q[6]
            d.mocap_pos[0]=[0.,0.,-1.]
            mj.mj_forward(m,d)
            for _ in range(30):mj.mj_step(m,d)
            yield seed,m.qpos0[16:].copy(),d.qpos.copy()
    finally:env.close()

if __name__=='__main__':
    for seed,before,after in canonical_starts():
        print(json.dumps(dict(seed=seed,initial=before.tolist(),settled=after.tolist())))
