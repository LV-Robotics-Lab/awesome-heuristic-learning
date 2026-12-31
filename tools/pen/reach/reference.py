"""Verify PR 22 inputs, run the original evaluator and prepare independent checks."""
import argparse
import csv
import hashlib
import gzip
import importlib.util
import json
import platform
import sys
from pathlib import Path
from unittest.mock import patch

import mujoco as mj
import numpy as np

REV='471f12247e3c43930d56d27bc1a8316595e73304'
HASHES={
    '1000b.py':'25606af846be4ffbfe518880969cfbc0ac7fdeeced36aef89eaacc452a5fc393',
    '365b.py':'03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',
    '1000b.csv':'2f5bd7b93d0ff0c172771f6a3da197122d138a62dabb8c3a52af4aa2cd3acb74',
    'eval.py':'9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205',
    'scene.npz':'04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc',
}
MODELS={
    '16':('mjb','c8e7f83c2552225a2f46370e9b04e6d736e67bd8f725d709502a6dcf58fbcc7b'),
    '17.6':('mjb_thick','657a00f4db177a3d11e7fb018092adaff9178178b89d9cef39cfd38e98e75083')
}
PLANS={'16':(88000000,1024),'17.6':(88100000,512),'14.4':(88200000,512),'19.2':(88300000,512)}
SAMPLE={'16':[88000000,88000021,88000001,88000113],'17.6':[88100001,88100009,88100000,88100002]}
PROGRAMS=['365b','1000b']
ROOT=Path(__file__).resolve().parents[3]/'docs/lab/pen/reach'


def sha(b):
    return hashlib.sha256(b).hexdigest()


def source(root):
    assert mj.__version__=='3.15.0' and np.__version__=='2.2.6'
    for name,digest in HASHES.items():
        assert sha((root/name).read_bytes())==digest,name
    def load(name):
        spec=importlib.util.spec_from_file_location('dex_'+name,root/(name+'.py'))
        mod=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod
    return load('eval'),{k:load(k).play for k in PROGRAMS}


def archive(root):
    with (root/'1000b.csv').open(encoding='utf-8') as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==2560
    groups={}
    for mm,(first,n) in PLANS.items():
        group=[r for r in rows if r['pen_mm']==mm]
        assert [int(r['seed']) for r in group]==list(range(first,first+n))
        wins=[sum(int(r[k+'_pass']) for r in group) for k in PROGRAMS]
        pairs={a+b:sum(r['365b_pass']==a and r['1000b_pass']==b for r in group)
               for a in '01' for b in '01'}
        groups[mm]=dict(first=first,n=n,passes=wins,pairs=pairs)
    assert [g['passes'] for g in groups.values()]==[[899,963],[434,489],[377,372],[290,427]]
    return groups,{int(r['seed']):r for r in rows}


def world(z,mm):
    key,digest=MODELS[mm]
    body=z[key].tobytes()
    assert sha(body)==digest
    model=mj.MjModel.from_binary_path('dex.mjb',{'dex.mjb':body})
    assert abs(model.geom_size[48,0]*2000-float(mm))<1e-5
    assert model.nu==44 and model.nq==29 and model.opt.timestep==.005
    return model,mj.MjData(model),(z['static'],z['dynamic'],z['speed'].item())


def commands(root,folder,env,programs,write):
    # Save only initial generalized coordinates and the single noisy sensor
    # sample in the gallery. Full command arrays stay in a local test folder.
    poses=[]
    with np.load(root/'scene.npz') as z,(folder/'commands.bin').open('xb') as out:
        for mm in MODELS:
            m,d,_=world(z,mm)
            start,n=PLANS[mm]
            for seed in range(start,start+n):
                eye=env.drop(m,d,seed)
                poses.append([*d.qpos[22:],*eye])
                for name in PROGRAMS:
                    intro,loop=programs[name](eye)
                    assert (len(intro),len(loop))==((48 if name=='1000b' else 0),48)
                    commands=np.asarray([*intro,*loop],dtype='<f8')
                    assert commands.shape==(len(intro)+48,22) and np.isfinite(commands).all()
                    out.write(commands.tobytes())
    array=np.asarray(poses,dtype='<f8')
    assert array.shape==(1536,13)
    data=array.tobytes()
    if write:
        with gzip.GzipFile(filename='',mode='wb',fileobj=(folder/'drops.bin').open('wb'),mtime=0) as f:
            f.write(data)
    else:
        packed=gzip.decompress((ROOT/'drops.bin').read_bytes())
        np.testing.assert_allclose(np.frombuffer(packed,dtype='<f8'),array.ravel(),rtol=0,atol=2e-15)
    print('1536 starting states',sha(data),flush=True)
    return sha(data)


def native(root,env,model,data,friction,mm,name,seed,row):
    # The evaluator integrates all 60 s, even after a drop. Observe first
    # floor contact independently, at the original 5 ms resolution.
    step=mj.mj_step
    index=0
    floor=None
    r,h=model.geom_size[48,:2]
    def observe(m,d):
        nonlocal floor,index
        step(m,d)
        index+=1
        if floor is not None:return
        w,x,y,z=d.qpos[25:]
        tilt=2*(x*z-w*y)
        if d.qpos[24]-h*abs(tilt)-r*np.sqrt(max(0,1-tilt*tilt))<=0:
            floor=index
    with patch.object(mj,'mj_step',observe):
        passed,turns=env.evaluate(model,data,friction,root/(name+'.py'),seed,None)
    assert index==12000
    recorded=dict(passed=row[name+'_pass']=='1',turns=float(row[name+'_turns']),
                  seconds=float(row[name+'_drop_s'] or 60))
    observed=dict(passed=bool(passed),turns=float(turns),seconds=(floor or index)/200)
    print(mm,seed,name,observed,recorded,flush=True)
    return dict(mm=mm,seed=seed,program=name,native=observed,published=recorded)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('unitree',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--prepare',action='store_true',help='write a new drops.bin in the test folder')
    args=p.parse_args()
    root=args.unitree.resolve()
    folder=args.out.resolve()
    folder.mkdir(exist_ok=True,parents=True)
    env,programs=source(root)
    groups,rows=archive(root)
    digest=commands(root,folder,env,programs,args.prepare)
    result=[]
    with np.load(root/'scene.npz') as z:
        for mm,seeds in SAMPLE.items():
            m,d,friction=world(z,mm)
            for seed in seeds:
                for name in PROGRAMS:
                    result.append(native(root,env,m,d,friction,mm,name,seed,rows[seed]))
    report=dict(commit=REV,source=HASHES,model={k:v[1] for k,v in MODELS.items()},inputs=digest,
                python=sys.version.split()[0],platform=platform.machine(),mujoco=mj.__version__,numpy=np.__version__,
                programs=PROGRAMS,published=groups,rows=result)
    (folder/'native.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    main()
