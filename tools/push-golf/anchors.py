"""Native probes and starting poses for environment.mjs. Analysis only."""
import argparse
import hashlib
import json
import os
from pathlib import Path

for key in ("OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENCV_FOR_THREADS_NUM"):
    os.environ[key]="1"
os.environ.update(SDL_VIDEODRIVER="dummy",SDL_AUDIODRIVER="dummy",PYGAME_HIDE_SUPPORT_PROMPT="1")

GALLERY = Path(__file__).resolve().parents[2]/"docs/lab/push-golf"
PROBES = [(360,300000,0),(360,300000,75),(360,300455,3),
          (257,300000,0),(257,300000,88),(257,300269,56),
          (283,100000,0),(283,100000,159),(283,100468,151),
          (283,100468,299),(283,300000,220)]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference",type=Path)
    root=parser.parse_args().reference.resolve()
    if root.is_relative_to(GALLERY.parents[1]):
        raise ValueError('Write the analysis outside docs')
    ref=json.loads((root/'reference.json').read_text())
    release=json.loads((GALLERY/'release.json').read_text())
    assert ref['pin']==release['pin']
    import gymnasium as gym
    import gym_pusht  # noqa: F401
    import cv2
    import numpy as np
    cv2.setNumThreads(1)
    actors={}
    for path in ('tasks/pusht.py','tasks/pusht-pixels.py','tasks/extra/pusht_hold.py'):
        raw=(GALLERY/(path.removeprefix('tasks/').replace('/','-')+'.txt')).read_bytes()
        assert [len(raw),hashlib.sha256(raw).hexdigest()]==release['files'][path]
        scope={}
        exec(compile(raw,path,"exec"),scope)
        actors[len(raw)]=scope["play"]
    def reset(seed):
        rng,_=gym.utils.seeding.np_random(seed)
        return [int(rng.integers(50,450)),int(rng.integers(50,450)),int(rng.integers(100,400)),
                int(rng.integers(100,400)),float(rng.uniform(-np.pi,np.pi))]
    def branch(n,seed,index,point,use_pointer):
        play=actors[n]
        env=gym.make("gym_pusht/PushT-v0",obs_type="pixels_agent_pos" if n==360 else "state")
        base=env.unwrapped
        try:
            def command(o):
                return np.clip(np.asarray(play(o),np.float32),0,512)
            obs,_=env.reset(seed=seed)
            for _ in range(index):
                obs,_,hit,trunc,_=env.step(command(obs))
                assert not (trunc or (hit and n!=283))
            origin=command(obs)
            target=np.asarray(point,np.float32) if use_pointer else origin
            step=base.space.step
            track=[]
            def record(dt):
                step(dt)
                track.append(list(base.agent.position))
            base.space.step=record
            obs,_,hit,trunc,info=env.step(target)
            assert len(track)==10
            after=[*base.agent.position,*base.agent.velocity,*base.block.position,base.block.angle,
                   *base.block.velocity,base.block.angular_velocity,base.n_contact_points]
            following=None if trunc or (n!=283 and hit) else command(obs).tolist()
            return dict(action=target.tolist(),original=origin.tolist(),track=track,state=after,
                        overlap=info["coverage"],following=following)
        finally:
            env.close()
    starts={s:reset(s) for lo in (100000,300000) for s in range(lo,lo+500)}
    probes=[]
    for n,seed,index in PROBES:
        pt=[128.25,311.75]
        pair=[branch(n,seed,index,pt,k) for k in (False,True)]
        probes.append(dict(n=n,seed=seed,index=index,target=pt,pair=pair))
    out=dict(pin=release["pin"],starts=starts,probes=probes)
    (root/'anchors.json').write_text(json.dumps(out,allow_nan=False)+'\n')
    print(len(starts),"reset poses",len(probes),"paired probes")

if __name__=="__main__":
    main()
