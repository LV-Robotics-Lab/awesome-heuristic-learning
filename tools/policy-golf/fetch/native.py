"""Reset the actual Gym environments and run one unchanged policy per trial.

Only the reset snapshot and goal are inputs to the browser. The private array
dumps below are for offline comparison. None are loaded by the gallery.
"""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import sys
from types import ModuleType
HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from verify import checked
import gymnasium as gym
import gymnasium_robotics
import mujoco
import numpy as np

TASKS = {'reach':'fetch-reach','push':'fetch-push','pick':'fetch-pick',
         'slide':'fetch-slide','hand':'hand-rotz'}


def run(task, env_id, policy, seed, load):
    hand = task == 'hand'
    env = gym.wrappers.FlattenObservation(gym.make(env_id))
    try:
        play = load(policy)
        obs, _ = env.reset(seed=seed)
        base = env.unwrapped
        m,d = base.model,base.data
        assert base.n_substeps == 20 and m.opt.timestep == .002
        assert not m.na and not np.any(d.qfrc_applied) and not np.any(d.xfrc_applied)
        assert (m.nq,m.nv,m.nu) == ((38,36,20) if hand else
                                      (15,15,0) if task=='reach' else (22,21,2 if task=='pick' else 0))
        assert env.spec.max_episode_steps == (100 if hand else 50)
        if hand:
            assert not base.relative_control and base.rotation_threshold==.1
            assert base.target_position=='ignore' and not base.ignore_z_target_rotation
            assert m.joint('object:joint').qposadr[0] == m.joint('object:joint').dofadr[0] == 24
        else:
            assert base.distance_threshold == .05 and base.block_gripper == (task!='pick')
            assert m.nmocap == m.neq == 1 and m.body_mocapid[m.eq_obj1id[0]] == 0
            assert m.site('robot0:grip').id==1
            assert list(m.jnt_qposadr[[m.joint(f'robot0:{side}_gripper_finger_joint').id for side in ('r','l')]]) == [13,14]
        cfg=dict(nq=m.nq,nv=m.nv,nu=m.nu,time=d.time,ngeom=m.ngeom,nbody=m.nbody,
                 weld=m.eq_data.ravel().tolist(),wrist=None if hand else int(m.eq_obj2id[0]),
                 grip=None if hand else m.site('robot0:grip').id,
                 obj=None if hand or task=='reach' else m.site('object0').id,
                 actuators=m.jnt_qposadr[m.actuator_trnid[:,0]].tolist() if not hand else [])
        start = np.concatenate([base.goal,d.qpos,d.qvel,d.qacc_warmstart,d.ctrl,
                                d.mocap_pos.ravel(),d.mocap_quat.ravel()])
        actions,observations,poses,ok = [],[obs.copy()],[d.qpos.copy()],[]
        for t in range(env.spec.max_episode_steps):
            act = np.clip(np.asarray(play(obs), np.float32),-1,1)
            assert np.isfinite(act).all()
            actions.append(act.copy())
            obs, _, done, timeout, info = env.step(act)
            observations.append(obs.copy())
            poses.append(d.qpos.copy())
            ok.append(int(info['is_success']))
            if done or timeout:
                break
        assert len(ok)==env.spec.max_episode_steps and np.isfinite(start).all()
        return cfg, dict(start=start,obs=observations,act=actions,pos=poses,ok=np.array(ok,np.uint8))
    finally:
        env.close()


def native(args):
    files=checked(args.checkout)
    common=ModuleType('common')
    exec(compile(files['common.py'],str(args.checkout/'common.py'),'exec'),common.__dict__)
    paths=json.loads(files['results/final.json'])
    envs={**common.HAND,**common.FETCH}
    gym.register_envs(gymnasium_robotics)
    assert (gym.__version__,gymnasium_robotics.__version__,mujoco.__version__,np.__version__)==('1.4.0','1.4.3','3.3.0','1.26.4')
    root=args.out
    root.mkdir(exist_ok=True,parents=True)
    for task in args.tasks:
        key=TASKS[task]
        code=paths[key]
        if args.reach_bytes:
            assert task=='reach' and args.reach_bytes in (21,25,30)
            code=f'tasks/frontier/fetch-reach_{args.reach_bytes}.py'
        tag=task+(str(args.reach_bytes) if args.reach_bytes else '')
        for lo in range(0,args.count,50):
            hi=min(lo+50,args.count)
            out=root/f'{tag}-{lo:03d}-{hi:03d}.npz'
            if args.resume and out.exists():
                continue
            states=[]
            for i in range(lo,hi):
                spec,record=run(task,envs[key],args.checkout/code,300000+i,common.load)
                assert not states or cfg==spec
                cfg=spec
                states.append(record)
            meta=json.dumps(cfg,sort_keys=True,allow_nan=False,indent=2)+'\n'
            path=root/(tag+'.json')
            if path.exists():
                assert path.read_text()==meta
            path.write_text(meta)
            arrays={k:np.stack([r[k] for r in states]) for k in record}
            np.savez(out,**arrays)
            print(tag,lo,hi,int(arrays['ok'][:,-1].sum()),int(arrays['ok'].max(axis=1).sum()),flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--tasks',nargs='+',choices=list(TASKS),default=['reach','slide','hand','push','pick'])
    p.add_argument('--count',type=int,choices=range(1,501),metavar='N',default=500)
    p.add_argument('--resume',action='store_true')
    p.add_argument('--reach-bytes',type=int)
    native(p.parse_args())
