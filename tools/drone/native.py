"""Run the released racer program in TUM's LSY Level 2 environment, on CPU."""
import argparse
import csv
from hashlib import sha256
import importlib.metadata
import json
from pathlib import Path
import sys

import numpy as np
import jax
import lsy_drone_racing
from crazyflow.sim.sim import rotor_vel_limits
from scipy.spatial.transform import Rotation

REVISION='1eee18e784b768a96a762386da5f245502f4fa72'
LSY='b68b703351f7c964197a1bf8e2d871dc7079674e'
FILES={
    'racer.py':'f707ba09624a89601782fecd63a5e48c0b85a3f894b5ac769a106ea921d705f4',
    'simulate.py':'dbf53d9617d9cffdd0a70022c7bdac906329a2272ee47667be9aa8a54ed4b091',
    'flights.csv':'099dd753b71c470a398ec5cc5954a62352f7bf171542ce008062187e8d2e563b',
    'crossings.csv':'cdee6c2ddbe3c7077ed0982adeba934709dba220b4c3f6eeaf39e34fd6c68492',
}
SEEDS=(*range(250000,250100),*range(701000,701032))


def tolist(x):
    return np.asarray(x).reshape(-1).tolist()


def digest(*args):
    return sha256(b''.join(np.array(arr,dtype='<f4').tobytes() for arr in args)).hexdigest()[:16]


def rowindex(path):
    result={}
    with path.open(newline='') as f:
        for row in csv.DictReader(f):
            if row['method'].startswith('racer_'):
                key=(int(row['seed']),row['method'][6:])
                result.setdefault(key,[]).append(row)
    return result


def scene(env,obs):
    d=env.unwrapped.data
    sim=d.sim_data
    assert sim.core.freq==500 and sim.controls.attitude.freq==sim.controls.force_torque.freq==500
    assert sim.core.steps.item()==0 and not obs['n_gates_passed']
    assert not obs['gates_visited'].any() and not obs['obstacles_visited'].any()
    assert not np.any(sim.states.rotor_vel) and not obs['ang_vel'].any() and not obs['vel'].any()
    assert all(x==1 for x in obs['gate_sequence_direction'])
    return dict(pos=tolist(obs['pos']),quat=tolist(obs['quat']),
                key=tolist(jax.random.key_data(sim.core.rng_key)),
                gates=tolist(d.gates_pos),rotations=tolist(d.gates_quat),poles=tolist(d.obstacles_pos),
                mass=sim.params.mass.item(),J=tolist(sim.params.J),inv=tolist(sim.params.J_inv))


def common(env,obs,pilot):
    d=env.unwrapped.data
    sim=d.sim_data
    s=env.unwrapped.sim
    param={k:tolist(v) for k,v in vars(sim.params).items() if k not in ('J','J_inv','mass')}
    att={k:tolist(v) for k,v in sim.controls.attitude.params.items()}
    ft={k:tolist(v) for k,v in sim.controls.force_torque.params.items()}
    return dict(mass=pilot.mass,physics=param,att=att,ft=ft,rpm=rotor_vel_limits(s.dynamics,s.drone),
                nominal=tolist(obs['gates_pos']),rotations=tolist(obs['gates_quat']),
                poles=tolist(obs['obstacles_pos']),order=tolist(obs['gate_sequence']),
                low=tolist(d.pos_limit_low),high=tolist(d.pos_limit_high),radius=d.sensor_range.item())


def packet(env,pilot,action,obs,term):
    # 0:17 body state. 17:23 onboard controller memory. 23:30 command and aim.
    # 30:34 visited flags, gate count and termination. 34:41 applied command and final force.
    sim=env.unwrapped.data.sim_data
    att=sim.controls.attitude
    mask=lambda flags:sum((1<<i) for i,value in enumerate(flags) if value)
    row=np.concatenate([obs['pos'],obs['vel'],obs['quat'],obs['ang_vel'],tolist(sim.states.rotor_vel),
                        tolist(att.r_int_error),tolist(att.prev_ang_vel),action,pilot.ref,
                        [mask(obs['gates_visited']),mask(obs['obstacles_visited']),int(obs['n_gates_passed']),int(term)],
                        tolist(att.cmd),tolist(sim.states.force)])
    assert row.shape==(41,) and np.isfinite(row).all()
    return row


def run(env,simulate,cfg,seed,method,study,events,out):
    obs,info=env.reset(seed=seed)
    reset=scene(env,obs)
    pilot=simulate.build(obs,info,cfg,'racer_'+method,'race100' if seed<300000 else 'standard')
    model=common(env,obs,pilot)
    pose=digest(obs['pos'],obs['vel'],obs['quat'])
    layout=digest(reset['gates'],reset['rotations'],reset['poles'])
    key=(seed,method)
    reported=study.get(key)
    trace=[]
    gates=[];coords=[];dev=0.
    for step in range(1,1501):
        action=pilot.compute_control(obs,info)
        assert action.shape==(4,) and np.isfinite(action).all()
        prior=obs
        obs,reward,term,trunc,info=env.step(action)
        done=pilot.step_callback(action,obs,reward,term,trunc,info)
        trace.append(packet(env,pilot,action,obs,term))
        if int(obs['n_gates_passed'])>len(gates):
            i=model['order'][len(gates)]
            r=Rotation.from_quat(np.array(reset['rotations']).reshape(4,4)[i])
            center=np.array(reset['gates']).reshape(4,3)[i]
            local=r.apply(np.stack([prior['pos'],obs['pos']])-center,inverse=True)
            gates.append(step);coords.append(local.tolist())
        if term or trunc or done:
            break
    with (out/f'{seed}-{method}.f32').open('xb') as f:
        np.asarray(trace,dtype='<f4').tofile(f)
    row=dict(seed=seed,method=method,panel=reported[0]['panel'] if reported else 'local',steps=step,
             crossings=len(gates),finished=int(len(gates)==5),gate_steps=' '.join(map(str,gates)),
             pose=pose,layout=layout,reference_steps='',reference_crossings='',reference_gate_steps='',max_event_error_m='',
             pose_match='',layout_match='')
    if reported:
        assert len(reported)==1
        ref=reported[0]
        expected=events.get(key,[])
        for record,actual in zip(expected,coords):
            target=np.array([[float(record[f'{side}_{axis}_m']) for axis in 'xyz'] for side in ['before','after']])
            dev=max(dev,float(np.max(np.abs(np.array(actual)-target))))
        row.update(reference_steps=int(ref['steps']),reference_crossings=int(ref['crossings']),
                   reference_gate_steps=' '.join(r['step'] for r in expected),max_event_error_m=dev,
                   pose_match=int(pose==ref['pose']),layout_match=int(layout==ref['layout']))
    return model,reset,row


def main(checkout,output,quick):
    jax.config.update('jax_compilation_cache_dir',str((output/'jax').resolve()))
    path=checkout/'extensions/drone'
    for name,digest in FILES.items():
        assert sha256((path/name).read_bytes()).hexdigest()==digest
    sys.path.insert(0,str(path.resolve()))
    import simulate
    assert Path(simulate.__file__).resolve()==(path/'simulate.py').resolve()
    cfgfile=Path(lsy_drone_racing.__file__).resolve().parents[1]/'config/level2.toml'
    assert sha256(cfgfile.read_bytes()).hexdigest()=='41e1d3fa92a5a3e0ef6e8571f7346c6ef92b2daa4bf8f269f7b21f3cab975bd6'
    versions={name:importlib.metadata.version(name) for name in
              ['numpy','scipy','crazyflow','jax','jaxlib','gymnasium','mujoco','mujoco-mjx','flax']}
    print('Simulation',versions,flush=True)
    cfg=simulate.load_config(cfgfile)
    cfg.sim.render=False
    e=cfg.env;e.control_mode='attitude';e.sensor_range=.70
    env=simulate.JaxToNumpy(simulate.gym.make(e.id,freq=e.freq,sim_config=cfg.sim,sensor_range=e.sensor_range,
                         control_mode=e.control_mode,track=e.track,disturbances=e.disturbances,
                         randomizations=e.randomizations,seed=123))
    output.mkdir(parents=True,exist_ok=True)
    starts={};base=None
    study=rowindex(path/'flights.csv')
    events=rowindex(path/'crossings.csv')
    assert len(study)==152
    try:
        with (output/'native.csv').open('x',newline='') as f:
            writer=None
            for seed in [250000,250003,250087,701000] if quick else SEEDS:
                for method in ['live','fixed']:
                    model,reset,row=run(env,simulate,cfg,seed,method,study,events,output)
                    if base is None:
                        base=model
                        print('Sample',row,flush=True)
                    assert model==base
                    assert starts.setdefault(seed,reset)==reset
                    if writer is None:
                        writer=csv.DictWriter(f,fieldnames=list(row),lineterminator='\n');writer.writeheader()
                    writer.writerow(row);f.flush()
                if seed%10==0 or len(starts)==132:
                    print(len(starts),seed,flush=True)
                    (output/'starts.json').write_text(json.dumps(dict(model=base,starts=starts),allow_nan=False))
        (output/'starts.json').write_text(json.dumps(dict(model=base,starts=starts),allow_nan=False))
    finally:
        env.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--quick',action='store_true')
    main(**vars(parser.parse_args()))
