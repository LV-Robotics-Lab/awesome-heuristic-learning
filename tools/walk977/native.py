"""Run the pinned headless upstream loop with passive measurement hooks."""
from pathlib import Path
import argparse
import contextlib
import gzip
import hashlib
import io
import json
import os
import platform
import struct
import sys
import time

for envvar in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','VECLIB_MAXIMUM_THREADS'):
    os.environ[envvar]='1'
import mujoco as mj
import numpy as np

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]/'docs/lab/walk977'
SOURCES=json.loads((HERE/'sources.json').read_bytes())
PARAM='GKORUkjyz'
CHECKS={0,1,2,5,10,25,50,100,120,180,249,250,251,299,375,499,500,501,749,999,
        1249,1499,1500,1501,1502,1549,1550,1551,1749,1999,2000,2499,2999,3000,
        3001,3049,3050,3051,3499,3999,4499,4500,4999,5999,6000,6999,7499,7999,8999,9999,10000}


def digest(b):
    return hashlib.sha256(b).hexdigest()


def check(repo,menagerie,names):
    if mj.__version__!='4.2.0':
        raise ValueError('Use MuJoCo 4.2.0')
    for name,sha in SOURCES['files'].items():
        if digest((repo/name).read_bytes())!=sha:
            raise ValueError(f'Wrong source {name}')
    for robot in names:
        for rel,sha in SOURCES['robots'][robot]['files'].items():
            if digest((menagerie/rel).read_bytes())!=sha:
                raise ValueError(f'Wrong Menagerie file {rel}')


def inspect_model(name):
    data=gzip.decompress((ROOT/'models'/f'{name}-model.bin').read_bytes())
    count,sha=json.loads((ROOT/'models.json').read_bytes())[name]['model']
    if len(data)!=count or digest(data)!=sha:
        raise ValueError('Unexpected static model')
    start=4+struct.unpack_from('<I',data)[0]
    config=json.loads(data[4:start])
    assets={}
    for key,n in config['files']:
        assets[key]=data[start:start+n]
        start+=n
    assert start==len(data)
    return mj.MjModel.from_xml_string(config['xml'],assets=assets)


def run(repo,menagerie,robot,shove,seconds,packed=False,stream=None):
    runner=(repo/'run.py').read_bytes()
    extra=robot not in ('go2','spot','anymal','g1','h1')
    if extra:
        marker=b'def load(name,'
        assert runner.count(marker)==1
        additions={robot:(SOURCES['robots'][robot]['folder'],.8,{})}
        runner=runner.replace(marker,b'ROBOTS.update('+repr(additions).encode()+b')\n'+marker)
    argv=[str(repo/'run.py'),robot,'--shove',str(shove),'--seconds',str(seconds),'--headless',
          '--menagerie',str(menagerie),'--code',str(repo/'walk.py')]
    program=compile(runner,argv[0],'exec')
    scope={'__name__':'__main__','__file__':argv[0]}
    first,second,solve=mj.mj_step1,mj.mj_step2,np.linalg.lstsq
    real_loader=mj.MjModel
    previous_argv=sys.argv
    k=solves=pulses=0
    rows=[]
    chain=hashlib.sha256()
    init={}
    sample={}
    target_tick=round(seconds/.002)
    periods=[]
    clipped=0
    def start(m,d):
        nonlocal sample
        first(m,d)
        if not k:
            p=scope['space']
            init.update(mass=float(m.body_mass.sum()),dt=float(m.opt.timestep),height=float(scope['height']),
                        speed=float(scope['speed']),motor=scope['motor'].tolist(),limit=scope['limit'].tolist(),
                        points=d.contact.pos.tolist(),geom2=d.contact.geom2.tolist(),nv=m.nv,
                        start=d.qpos.tolist(),params=[float(p[key]) for key in PARAM])
        if k in CHECKS or k==target_tick-1:
            sample=dict(k=k,t=float(d.time),xyz=d.subtree_com[1].tolist(),
                        active=d.ncon,geom=d.contact.geom2.tolist(),passes=[])
        else:
            sample=None
    def solving(A,b,*args,**kwargs):
        nonlocal solves
        result=solve(A,b,*args,**kwargs)
        solves+=1
        if sample is not None:
            x,res,rank,sigma=result
            sample['passes'].append(dict(shape=list(A.shape),rank=int(rank),
                l2=float(np.linalg.norm(A@x-b)),minSingular=float(sigma[-1]),
                forces=x[scope['M'].nv:].reshape(-1,3)[:,2].tolist()))
        return result
    def finish(m,d):
        nonlocal k,pulses,clipped
        f=float(d.xfrc_applied[1,1])
        if f:
            if not periods or periods[-1]['last']!=k-1 or f!=periods[-1]['force']:
                periods.append(dict(first=k,start=float(d.time),force=f))
            periods[-1]['last']=k
            pulses+=1
        if sample is not None:
            sample.update(force=f,ctrl=d.ctrl.tolist())
        clipped+=int((np.abs(d.ctrl)==scope['limit']).sum())
        second(m,d)
        if sample is not None:
            sample['base']=d.qpos[:7].tolist()
            rows.append(sample)
        data=d.qpos.astype('<f8').tobytes()+d.qvel.astype('<f8').tobytes()+d.ctrl.astype('<f8').tobytes()
        chain.update(data)
        if stream is not None:
            stream.write(data)
            stream.write(struct.pack('<5d',*d.subtree_com[1],float(d.ncon),f))
        k+=1
    t0=time.monotonic()
    output=io.StringIO()
    try:
        sys.argv=argv
        if packed:
            class BrowserModel:
                @staticmethod
                def from_xml_path(_):
                    mj.MjModel=real_loader
                    return inspect_model(robot)
            mj.MjModel=BrowserModel
        mj.mj_step1,mj.mj_step2= start,finish
        np.linalg.lstsq=solving
        with contextlib.redirect_stdout(output):
            exec(program,scope)
    finally:
        mj.MjModel=real_loader
        mj.mj_step1,mj.mj_step2=first,second
        np.linalg.lstsq=solve
        sys.argv=previous_argv
    elapsed=time.monotonic()-t0
    d,m=scope['d'],scope['M']
    assert solves==k*3 and d.time>0 and abs(d.time-k*m.opt.timestep)<1e-8
    assert np.all(np.isfinite(d.qpos)) and np.all(np.isfinite(d.qvel))
    result=dict(robot=robot,extension=extra,shove=shove,duration=seconds,ticks=k,solves=solves,
                time=float(d.time),fell=bool(d.subtree_com[1,2]<.6*init['height']),
                center=d.subtree_com[1].tolist(),base=d.qpos[:7].tolist(),pushTicks=pulses,
                schedule=periods,clipped=clipped,digest=chain.hexdigest(),summary=output.getvalue().splitlines()[-1])
    print(f"{robot:8} shove {shove:0.2f}   {k:5} steps   {elapsed:6.2f} s  {result['summary']}",flush=True)
    return dict(init=init,result=result,rows=rows)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo',type=Path)
    parser.add_argument('menagerie',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--robots',nargs='+',choices=list(SOURCES['robots']),default=list(SOURCES['robots']))
    parser.add_argument('--shove',nargs='+',type=float,default=[0.,.5])
    parser.add_argument('--seconds',type=float,default=20.)
    parser.add_argument('--packed',action='store_true')
    parser.add_argument('--states',action='store_true',help='Write local rows for browser comparisons')
    args=parser.parse_args()
    if sys.flags.optimize:
        raise ValueError('Leave assertions enabled')
    repo,menagerie=args.repo.resolve(),args.menagerie.resolve()
    check(repo,menagerie,args.robots)
    if args.out.exists():
        raise ValueError('Pick an unused output directory')
    args.out.mkdir(parents=True)
    report=dict(commit=SOURCES['REV'],menagerie=SOURCES['MEN'],packed=args.packed,
        python=platform.python_version(),numpy=np.__version__,mujoco=mj.__version__,
        system=platform.system(),arch=platform.machine(),models={},runs=[])
    for amount in args.shove:
        for robot in args.robots:
            archive=args.out/f'{robot}-{amount:g}.bin'
            with archive.open('wb') if args.states else contextlib.nullcontext() as stream:
                data=run(repo,menagerie,robot,amount,args.seconds,args.packed,stream)
            report['models'][robot]=data['init']
            report['runs'].append(data['result'])
            sample=f'{robot}-{amount:g}.json'
            (args.out/sample).write_text(json.dumps(data,separators=(',',':'))+'\n')
    (args.out/'native.json').write_text(json.dumps(report,indent=2)+'\n')


if __name__=='__main__':
    main()
