#!/usr/bin/env python3
"""Run the original demo.py for fixed configurations and keep numerical probes."""
from pathlib import Path
import hashlib
import json
import os
import sys
import argparse
import time
import numpy as np
import mujoco as mj
from fetch import ASSETS, verify

def streams(seed):
    out=[]
    for i in range(5):
        a=np.random.default_rng([seed,i] if i else seed).bit_generator.state["state"]
        out.append([str(a["state"]),str(a["inc"])])
    return out

def main(src,tmp,skip):
    if mj.__version__!='3.16.0': raise RuntimeError(mj.__version__)
    for key,sha in ASSETS['files'].items():
        verify((src/key).read_bytes(),sha)
    sys.path.insert(0,str(src.resolve()))
    import demo
    tmp.mkdir(parents=True,exist_ok=True)
    seeds=[0,5,17,24]
    (tmp/'streams.json').write_text(json.dumps({n:streams(n) for n in seeds},indent=2)+'\n')
    jobs=[dict(controller='pace'+str(v),seed=seed,lane=lane,mode=mode)
          for seed in (5,0,17,24) for mode in ('calm','push','noise','stress')
          for lane in demo.LANES for v in (24,17)]
    print('versions',mj.__version__, np.__version__, 'cases',len(jobs),flush=True)
    # Capture only uncompressed arrays. Do not touch integration, contact, control or scoring.
    save,mstep=np.savez_compressed,mj.mj_step
    started=time.perf_counter()
    try:
        for i,opt in enumerate(jobs):
            stem=str(i).zfill(3)
            target=tmp/(stem+'.json')
            if skip and target.exists():
                if json.loads(target.read_text())['input']!=opt: raise ValueError('Mismatched cache')
                continue
            rows=[]
            def stamp(m,d):
                n=len(rows)
                if n==0 or n%10==9: rows.append(np.hstack([d.qvel.copy(),d.ctrl.copy()]))
                else: rows.append(None)
                mstep(m,d)
            mj.mj_step=stamp
            log={}
            def store(dst,**kw):
                log.update(kw)
            np.savez_compressed=store
            summary=demo.run(**opt,save='numeric')
            n=summary['updates']
            extra=np.array([r for r in rows if r is not None])
            if len(rows)!=10*n-1 or len(extra)!=n:raise RuntimeError('Unexpected step schedule')
            scans=np.concatenate([log['xy'][...,0].reshape(n,2,49),log['xy'][...,1].reshape(n,2,49),log['h'].reshape(n,2,49)],axis=2)
            arrays=[log['pos'],extra,log['obs'],log['centres'],scans,log['order'],log['info']]
            matrix=np.concatenate([x.reshape(n,-1) for x in arrays],axis=1).astype('<f8')
            if not np.isfinite(matrix).all() or matrix.shape!=(n,648):raise ValueError(matrix.shape)
            matrix.tofile(tmp/(stem+'.f64'))
            row=dict(input=opt,output=summary,id=stem,sha256=hashlib.sha256(matrix.tobytes()).hexdigest())
            target.write_text(json.dumps(row)+'\n')
            print(stem,*opt.values(),n,summary['result'],round(time.perf_counter()-started,1),flush=True)
    finally:
        mj.mj_step=mstep
        np.savez_compressed=save
    (tmp/'trials.json').write_text(json.dumps([json.loads((tmp/(str(i).zfill(3)+'.json')).read_text()) for i in range(len(jobs))],indent=2)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('work',type=Path)
    p.add_argument('--skip',action='store_true')
    args=p.parse_args()
    main(args.source.resolve(),args.work.resolve(),args.skip)
