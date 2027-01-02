"""Export fresh Level 2 resets. Native records are for offline comparisons only."""
import json,sys,os,hashlib
from pathlib import Path
import numpy as np
import gymnasium as gym
import jax
from gymnasium.wrappers.jax_to_numpy import JaxToNumpy
from hl_race.envs import level_config,env_kwargs
from hl_race.controller import HeuristicRaceController
from hl_race import policy

T=Path(__file__).resolve().parent
D=T.parents[1]/'docs/lab/lsy-safe4'
sys.path.insert(0,str(T.parent))
from drone.native import scene,tolist
S=Path(policy.__file__).parent
O=Path(sys.argv[1]).resolve()
O.mkdir(parents=True,exist_ok=True)
jax.config.update('jax_compilation_cache_dir',str(O/'jax'))
sha='470fc24df6704c706eb5068b52ca87e7232d36d1'
files=['geometry.py','policy.py','plan.py','refine.py','plans/safe4.json','plans/race6.json']
hashes={f:hashlib.sha256((S/f).read_bytes()).hexdigest() for f in files}
cfg=level_config(2)
cfg.sim.render=False
env=JaxToNumpy(gym.make(cfg.env.id,seed=0,**env_kwargs(2)))
starts={}
mask=lambda flags:sum((1<<i) for i,v in enumerate(flags) if v)
for seed in [*range(6),*range(4000,4006)]:
    for variant in ['safe4','race6','ablate']:
        os.environ['HL_RACE_PLAN']='safe4' if variant=='ablate' else variant
        obs,info=env.reset(seed=seed)
        spec=scene(env,obs)
        assert starts.setdefault(seed,spec)==spec
        sim=env.unwrapped.data.sim_data
        params={k:tolist(v) for k,v in sim.controls.state.params.items()}
        assert sim.controls.state.freq==50 and sim.core.freq==500 and cfg.env.sensor_range==.7
        a=HeuristicRaceController(obs,info,cfg)
        p=a.policy
        if variant=='ablate':p.features=p.features-{'refine'}
        rows=[]
        for k in range(1500):
            u=a.compute_control(obs,info)
            obs,reward,term,trunc,info=env.step(u)
            d=env.unwrapped.data.sim_data
            row=np.concatenate([obs['pos'],obs['vel'],obs['quat'],obs['ang_vel'],tolist(d.states.rotor_vel),
                            u,tolist(d.controls.state.cmd),tolist(d.controls.attitude.cmd),
                            [mask(obs['gates_visited']),mask(obs['obstacles_visited']),int(obs['n_gates_passed']),int(term)],
                            p.ref[0,0],p.knots[0].ravel(),tolist(d.states.force)])
            assert row.size==108 and np.isfinite(row).all(),row.size
            rows.append(row)
            if term or trunc:break
        np.asarray(rows,'<f4').tofile(O/f'{seed}-{variant}.f32')
        print(seed,variant,k+1,obs['n_gates_passed'],flush=True)
        if seed==0:
            print(params,flush=True)
        result=dict(sha=sha,hashes=hashes,starts=starts,state=params)
        (D/'levels.js').write_text('// Native Level 2 resets from tools/lsy-safe4/native.py\nexport const levels='+json.dumps(result,separators=(',',':'))+';\n')
env.close()
