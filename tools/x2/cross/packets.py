"""Replay the actual browser sensor and command history through native code."""
import argparse
import gzip
import json
import os
from pathlib import Path
import subprocess as sp
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace

sys.path.insert(0,str(Path(__file__).resolve().parent))
from native import ROBOTS, controller, validate, mujoco, np


def compare(packet, ref, agent, plant):
    nj=len(plant.JOINTS)
    w=10+2*nj
    sent=packet[:,-nj:]
    errors=[]
    for k in range(len(sent)):
        sensors=packet[k,:w if k==0 else 4*w].reshape(-1,w)
        gyro,accel,quat,pos,vel=np.split(sensors,(3,6,10,10+nj),axis=1)
        obs=SimpleNamespace(step=k,issued=sent[:k].copy(),gyro=gyro,accel=accel,quat=quat,
                            joint_pos=pos,joint_vel=vel)
        preview=ref.window(k,min(len(ref),k+51))
        if k==0:
            agent.reset(None,preview)
        raw=agent.act(obs,preview)
        errors.append(np.abs(plant.full(raw)-sent[k])[plant.DRIVEN])
    x=np.asarray(errors)
    assert x.shape==(500,len(plant.DRIVEN)) and np.isfinite(x).all()
    return dict(first=float(x[0].max()),median=float(np.median(x)),p99=float(np.quantile(x,.99)),
                maximum=float(x.max()),rms=float(np.sqrt(np.mean(x*x))),count=x.size,
                faults=int(agent.planner.faults),guards=int(agent.guards))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--robot',choices=ROBOTS)
    opt=p.parse_args()
    if not opt.robot:
        for name in ROBOTS:
            sp.run([sys.executable,'-IB',__file__,*sys.argv[1:],'--robot',name],check=True)
        return
    root=opt.root.resolve()/'code_cross'
    validate(root)
    assert mujoco.__version__=='3.11.0'
    sys.path.insert(0,str(root))
    name=opt.robot
    os.environ['CBWBT_ROBOT']=name
    from cbwbt import motion,plant
    folder=opt.out/name/'browser'
    ref=motion.load(root/'examples'/(name+'.npz'))
    with TemporaryDirectory() as tmp:
        mod=controller(root,Path(tmp),True)
        for level in (1,0):
            mod.LEVEL=level
            agent=mod.Controller(plant.build())
            for condition in ('official','official_delay','hardware'):
                for seed in (0,1,2):
                    key=f'{level}-{condition}-{seed}'
                    buf=gzip.decompress((folder/(key+'.input.gz')).read_bytes())
                    packet=np.frombuffer(buf,dtype='<f8').reshape(500,-1)
                    row=compare(packet,ref,agent,plant)
                    (folder/(key+'.comparison.json')).write_text(json.dumps(row)+'\n')
                    print(name,key,row['rms'],row['maximum'],flush=True)

if __name__=='__main__':
    main()
