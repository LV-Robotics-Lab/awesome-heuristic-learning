"""Generate private, temporary reference arrays. Supply a fresh local directory."""
import argparse
from functools import wraps
from pathlib import Path
import numpy as np
from native import upstream, dump


def collect(src,lib,dst):
    dst.mkdir(parents=True,exist_ok=False)
    with upstream(src,lib) as (env,starts,lang,s,controller,push_seed,seed,mj):
        import demo
        original=demo.verify

        @wraps(original)
        def read(actions, phases):
            original(actions, phases)
            np.asarray(actions,dtype='<f8').tofile(dst/'commands.raw')
            (dst/'phases.txt').write_text(dump(phases))
        demo.verify=read
        demo.main()
        demo.verify=original

        d=env.sim.data._data
        old=env.sim.step
        def after_step():
            r=old()
            samples.append(np.concatenate([d.qpos,d.qvel,d.ctrl,d.qacc_warmstart]))
            return r

        env.sim.step=after_step
        obs=env.env._observables['agentview_image']
        sensor=obs._sensor

        @wraps(sensor)
        def observed(*a,**kw):
            times.append(d.time)
            return sensor(*a,**kw)
        obs._sensor=observed
        for j in range(30,50):
            samples=[]
            times=[]
            x=s.start(env,starts[j],seed(1,1,j))
            assert len(samples)==250 and abs(times[-1]-.498)<1e-10
            np.asarray(samples,dtype='<f8').tofile(dst/f'{j}-steps.raw')
            for label in ('agentview','robot0_eye_in_hand'):
                rgb=x[label+'_image'][::-1].copy()
                rgb.tofile(dst/f'{j}-{label}.rgb')
            s.robot(x).astype('<f8').tofile(dst/f'{j}-pose.raw')
            print('Reference',j,'substeps',len(samples),'exposure',times[-1],flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ['src','lib','dst']:
        p.add_argument(k,type=Path)
    a=p.parse_args()
    collect(a.src.resolve(),a.lib.resolve(),a.dst.resolve())
