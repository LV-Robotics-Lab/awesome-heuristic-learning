"""Generate the five compiled initial worlds and all 25,000 initial conditions."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import struct
import sys

import numpy as np
import mujoco as mj

HERE=Path(__file__).resolve().parent
RUNTIME=HERE.parents[1]/'docs/lab/myjepa'
REV='e95d4ab2b841a7b1eec80c48d42be0c1657407fc'
CONFIG='38acd1420069e8dc38d417898745491c91a5a9e74f297d8d6fd3a9434b428402'
LOCAL='7652d23277890492e1e7ba6bf75cdcbb8ef51e75dbee8f9ccdd2d4c4e1ddc703'
TASKS=['jepa','cube','marker','buds','push']

def digest(data):
    return hashlib.sha256(data).hexdigest()

def checked(path,expected):
    data=path.read_bytes()
    if digest(data)!=expected:
        raise ValueError('Unexpected bytes in '+str(path))
    return data

def setup(source):
    if mj.__version__!='4.2.0' or np.__version__!='2.6.0':
        raise ValueError('Expected MuJoCo 4.2.0 and NumPy 2.6.0')
    cfg=json.loads(checked(source/'reports/rgb/rgb-test-1798549088498491896/config.json',CONFIG))
    for name,sha in cfg['files'].items():
        checked(source/name,sha)
    if sys.platform=='darwin':
        from mac import install_adapter
        install_adapter()
    os.chdir(source)
    sys.path.insert(0,str(source))
    return cfg

def starts(cfg,manifest=None):
    if manifest:
        content=checked(manifest,LOCAL)
        yield from map(json.loads,content.splitlines())
        return
    from jointed.layout import sample
    h=hashlib.sha256()
    for j in range(cfg['n']):
        for i,task in enumerate(TASKS):
            seed=(cfg['root']<<36)|(j<<4)|(i<<1)|1
            c=dict(seed=seed,**sample(task,'test',seed))
            h.update((json.dumps(c)+'\n').encode())
            yield c
    if h.hexdigest()!=LOCAL:
        raise ValueError('The generated set differs from the recorded macOS manifest')

def describe(task):
    from jointed.model import build,ik,home
    m,n=build(task)
    b=bytearray(mj.mj_sizeModel(m))
    mj.mj_saveModel(m,None,np.frombuffer(b,dtype=np.uint8))
    meta=dict(n=n,nq=m.nq,nu=m.nu,ngeom=m.ngeom,dt=m.opt.timestep,
              bodies=[m.body(i).name for i in range(m.nbody)],
              wrists=[m.camera('wrist'+str(i)).id for i in range(2)],
              rest=[list(p) for p in home(task)],
              q=[q for i,p in enumerate(home(task)) for q in ik(i,p,task=='cube' and i==0)])
    return meta,b

def pack(record):
    s=np.random.default_rng(record['sensor']).bit_generator.state['state']
    numbers=[*record['goal'],record['scale'],record['grip'],record['lid']]
    for p in (*record['poses'],*record['pushes']):
        numbers.extend(p)
    return (s['state'].to_bytes(16,'little')+s['inc'].to_bytes(16,'little')+
            struct.pack('<'+str(len(numbers))+'d',*numbers))

def save(folder,task,root,table):
    meta,model=describe(task)
    assert len(table)==5000
    data=b''.join(map(pack,table))
    meta.update(task=task,root=str(root),stride=len(data)//len(table),model=len(model))
    header=json.dumps(meta,separators=(',',':')).encode()
    raw=struct.pack('<I',len(header))+header+model+data
    with (folder/(task+'.bin')).open('wb') as stream:
        with gzip.GzipFile(filename='',mode='wb',fileobj=stream,mtime=0) as z:
            z.write(raw)
    print(task,meta['ngeom'],len(raw),stream.name,flush=True)
    return digest(raw)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('--manifest',type=Path)
    p.add_argument('--out',type=Path,default=RUNTIME)
    args=p.parse_args()
    folder=args.out.resolve()
    manifest=args.manifest.resolve() if args.manifest else None
    info=setup(args.source.resolve())
    grouped={t:[] for t in TASKS}
    for r in starts(info,manifest):
        bucket=grouped[r['task']]
        expected=(info['root']<<36)|(len(bucket)<<4)|(TASKS.index(r['task'])<<1)|1
        assert r['seed']==expected
        bucket.append(r)
    folder.mkdir(parents=True,exist_ok=True)
    hashes={t:save(folder,t,info['root'],grouped[t]) for t in TASKS}
    (folder/'starts.js').write_text('export const hashes='+json.dumps(hashes,indent=2)+';\n')
