"""Freeze the official course, starting state and unchanged controller source."""
from contextlib import chdir
from dataclasses import asdict
from pathlib import Path
import argparse
import gzip
import hashlib
import json

import mujoco as mj
import numpy as np

from native import controllers, module, plain

DEST = Path(__file__).resolve().parents[2]/'docs/lab/g1bike'
REV = '3bc51c4efff2cfc3bd25a9d521d69f2e19c63fdc'
G1 = 'cda5236f98383f6fbaa4820c6b18dba892cd087f'


def digest(b):
    return hashlib.sha256(b).hexdigest()


def splice(base,blob):
    # MJB stores the same G1 mesh arrays, at different offsets.
    # A literal chunk is addressed by -(offset+1).
    out=bytearray()
    ops=[]
    delta=0
    unit=65536
    for a in range(0,len(blob),unit):
        part=blob[a:a+unit]
        k=a+delta
        if k<0 or base[k:k+unit]!=part:
            k=base.find(part,max(0,a-1048576),a+1048576+unit)
            if k<0:
                k=-len(out)-1
                out.extend(part)
            else:
                delta=k-a
        if ops and ((k>=0 and ops[-1][0]>=0 and sum(ops[-1])==k)
                    or (k<0 and ops[-1][0]<0 and ops[-1][0]-ops[-1][1]==k)):
            ops[-1][1]+=len(part)
        else:
            ops.append([k,len(part)])
    assert blob==b''.join(base[k:k+n] if k>=0 else out[-1-k:-1-k+n] for k,n in ops)
    return ops,bytes(out)


def manifest(root,output):
    assert mj.__version__=='3.16.0'
    sim=module(root)
    entries=controllers(root)
    assert len(entries)==420
    g1=sim.env.rider.G1_XML
    assert hashlib.sha1(b'blob 23446\0'+g1.read_bytes()).hexdigest()=='eac40717db423cbdcc03f1fbbbbff37425552396'
    output.mkdir(parents=True,exist_ok=True)
    defs={name:dict(kind=kind,inside=inside,params=params) for name,kind,inside,params in sim.final_tests()}
    assert len(defs)==28
    inputs=dict(source=REV,robot=G1,version=mj.__version__,assets={},models={},tests=defs,riders={})
    def copy(path,name):
        data=path.read_bytes()
        d=output/'source'/name
        d.parent.mkdir(exist_ok=True,parents=True)
        d.write_bytes(data)
        inputs['assets'][name]=digest(data)
        return name
    for key in ('env','rider','bike','whipple'):
        copy(root/f'code/src/thinking_faster/{key}.py',key+'.py.txt')
    copy(root/'code/LICENSE','LICENSE.txt')
    copy(g1.parent/'LICENSE','unitree-LICENSE.txt')
    for item in entries:
        if item['run'] in inputs['riders']: continue
        path=root/'controllers'/item['run']/'code'
        take=[]
        for f in sorted(path.iterdir()):
            if f.name in ('controller.py','kin.py','nav.py','g1kin.py','estimator.py','path.py','fastfk.py',
                          'armtable.json','tables.npz','state_example.json','steer_table.json'):
                take.append(copy(f,item['run']+'/'+f.name+('.bin' if f.suffix=='.npz' else '.txt')))
        inputs['riders'][item['run']]=dict(mount=item['setup'],author=item['rider'],files=take)
    (output/'source/.gitattributes').write_text('* -text -diff\n')
    base=None
    # Short, reproducible asset names, with the model's own mesh directory.
    with chdir(g1.parent):
        sim.env.rider.G1_XML=Path('g1.xml')
        for mount in ('bolted','free','free-pedal'):
            ride=sim.env.Ride(sim.conditions_for(mount))
            m,d=ride.model,ride.data
            a=np.zeros(mj.mj_sizeModel(m),np.uint8)
            mj.mj_saveModel(m,buffer=a)
            b=a.tobytes()
            assert b'/Users/' not in b and b'/home/' not in b and str(root).encode() not in b
            ops,blob=([],b) if base is None else splice(base,b)
            if base is None:base=b
            payload=gzip.compress(blob,compresslevel=6,mtime=0)
            (output/(mount+'.bin')).write_bytes(payload)
            print(mount,len(b),len(payload),len(ops),m.nbody,m.ngeom,m.nmesh,m.nq,m.nu,flush=True)
            # Environment indices and constants only. The simulator produces the observations.
            attrs='joints _qadr _vadr _act _lo _hi _drive _torso _pack _pack_geom _frame _tires _posts _mass _wheel_dof _rear_radius _steps_per_control _targets _facing _last_xy targets throttle'.split()
            if ride.free:
                attrs+=' _g1_free _pelvis _seat _pedals _feet _pelvis_geoms _grip_eq _grip_sites _clip_eq _clip_bodies'.split()
            settings={name:getattr(ride,name) for name in attrs}
            settings['_g1_geoms']=sorted(ride._g1_geoms)
            joints={m.joint(i).name:[int(m.jnt_qposadr[i]),int(m.jnt_dofadr[i])] for i in range(m.njnt)}
            body=[m.body(i).name for i in range(m.nbody)]
            init={f:getattr(d,f) for f in ('qpos','qvel','ctrl','eq_active','mocap_pos','mocap_quat','qacc_warmstart')}
            settings['_saddle']=m.site('saddle').id
            raw=dict(ops=ops,length=len(b),digest=digest(b),file=digest(blob),robot=body,
                     settings=settings,joints=joints,initial=init,conditions=asdict(ride.conditions),
                     constants={name:getattr(sim.env,name) for name in
                         'CLIP_PULL CLIP_TWIST CHAIN_RATIO ROLLING DRAG_AREA AIR GRIP_STRENGTH REGRAB RECLIP_ANGLE'.split()})
            inputs['models'][mount]=json.loads(json.dumps(raw,default=plain,allow_nan=False))
    content=json.dumps(inputs,separators=(',',':'),sort_keys=False,allow_nan=False)+'\n'
    (output/'config.json').write_text(content)
    print('manifest',digest(content.encode()))


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('root',type=Path)
    ap.add_argument('--output',type=Path,default=DEST)
    args=ap.parse_args()
    manifest(args.root.resolve(),args.output.resolve())
