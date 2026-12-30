"""Compile only initial environments. The optional reference log never goes in the browser package."""
import argparse
import csv
import gzip
import hashlib
import json
import os
from pathlib import Path
import struct
import sys
import time
import numpy as np
import mujoco as mj
import cv2

EXPECTED = '538756267350f935a28b1cd024d345fb62c21fefa176635898093e13ea0db630'
HERE = Path(__file__).resolve().parents[2]/'docs/lab/gaofive'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def check(folder):
    index = (folder/'results/manifest.json').read_bytes()
    if sha(index)!=EXPECTED:
        raise ValueError('Gao release hash mismatch')
    for path, digest in json.loads(index)['sha256'].items():
        if sha((folder/path).read_bytes())!=digest:
            raise ValueError('Source mismatch at '+path)
    os.chdir(folder)
    sys.path.insert(0,str(folder))
    from protocol import read
    if (mj.__version__,np.__version__,cv2.__version__)!=('3.3.7','2.2.6','4.12.0'):
        raise ValueError('Use the upstream requirements')
    return read()


def store(target,buf):
    with target.open('wb') as fp:
        with gzip.GzipFile(filename='',mode='wb',fileobj=fp,mtime=0,compresslevel=6) as gz:
            gz.write(buf)
    print(target.name,len(buf),target.stat().st_size,sha(buf),flush=True)
    return sha(buf)


def compile_group(folder,name,seeds):
    from sim import Trial
    metadata=[]
    models=[]
    for seed in seeds:
        tr=Trial(name,seed,stress=True)
        m=tr.m
        if not metadata:
            layout=dict(nq=m.nq,nv=m.nv,bodies=[m.body(i).name for i in range(m.nbody)],
                types=m.geom_type.tolist(),body=m.geom_bodyid.tolist(),
                joints={m.joint(i).name:int(m.jnt_qposadr[i]) for i in range(m.njnt) if m.joint(i).name})
        buf=np.empty(mj.mj_sizeModel(m),dtype=np.uint8)
        mj.mj_saveModel(m,None,buf)
        # Only physical model data and sensor setup. Xor with model zero to
        # compress the common geometry and servo constants losslessly.
        if not models: base=buf.copy()
        models.append(buf if not models else buf^base)
        metadata.append([seed,tr.cam.tolist(),tr.light.tolist(),tr.events])
    meta=json.dumps(dict(**layout,layouts=metadata,stride=len(base)),separators=(',',':')).encode()
    data=struct.pack('<I',len(meta))+meta+b''.join(m.tobytes() for m in models)
    return store(folder/(name+'.bin'),data)


def run_reference(config,file):
    from sim import Trial
    from calibrate import calibrated
    table={(r['task'],int(r['index'])):r for r in csv.DictReader(open('results/test.csv'))}
    start=time.monotonic()
    with file.open('w') as out:
        for name in config['tasks']:
            count=matched=0
            for i,seed in enumerate(config['test']):
                row=table[name,i]
                assert int(row['seed'])==seed
                env=Trial(name,seed,stress=True)
                reads=[];actions=[];rectangles=[]
                sensor,controller,rectangle=env.see,env.send,cv2.minAreaRect
                def see():
                    im=sensor()
                    reads.append([env.t,sha(im)])
                    return im
                def send(q):
                    actions.append(q.copy())
                    return controller(q)
                def rect(b):
                    r=rectangle(b);rectangles.append([*r[0],r[-1]])
                    return r
                try:
                    cv2.minAreaRect=rect
                    env.see,env.send=see,send
                    ok,mm,deg=env.run(calibrated)
                finally:
                    cv2.minAreaRect=rectangle
                count+=int(ok)
                published=[bool(int(row['passed'])),float(row['mm']),float(row['deg']),int(row['frames']),int(row['images'])]
                matched+=int(ok==published[0])
                print(json.dumps(dict(task=name,index=i,seed=seed,ok=ok,mm=mm,deg=deg,frames=env.t,
                    reads=reads,cmd=sha(np.array(actions)),rects=rectangles,published=published),separators=(',',':')),file=out,flush=True)
            print(name,count,'of 100,',matched,'outcomes equal,',round(time.monotonic()-start,1),'s elapsed',flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('upstream', type=Path)
    p.add_argument('--reference', type=Path)
    p.add_argument('--out', type=Path, default=HERE)
    args = p.parse_args()
    folder=args.out.resolve()
    file=args.reference.resolve() if args.reference else None
    cfg=check(args.upstream.resolve())
    if not file:
        folder.mkdir(exist_ok=True,parents=True)
        digests={'engine':sha(gzip.decompress((folder/'engine.bin').read_bytes())),
                 'pairs':sha((folder/'pairs.json').read_bytes())}
        for name in cfg['tasks']:
            digests[name]=compile_group(folder,name,cfg['test'])
        (folder/'manifest.js').write_text('export const hashes='+json.dumps(digests,indent=2)
            +';\nexport const seeds='+json.dumps(cfg['test'])+';\n')
    else:
        run_reference(cfg,file)


if __name__=='__main__':
    main()
