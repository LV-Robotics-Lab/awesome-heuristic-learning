"""Verify the eight shared browser models against a fresh native compilation.

Check every exposed numeric model array and solver setting. MJB archives
contain build-specific mesh path metadata, so hashes certify each artifact
individually. The alignment test ignores strings and path offsets.
"""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys
import tempfile

import numpy as np

from earlier import KEYS, OLD

COMMON=Path(__file__).resolve().parents[2]/'docs/lab/nero'


def blob(path,signature):
    data=gzip.decompress(path.read_bytes())
    assert [len(data),sha256(data).hexdigest()]==signature,path.name
    return data


def restore(base,patch,signature):
    chunks=[]
    ptr=0
    while ptr<len(patch):
        offset,count=struct.unpack_from('<iI',patch,ptr)
        ptr+=8
        if offset<0:
            chunks.append(patch[ptr:ptr+count])
            ptr+=count
        else:
            chunks.append(base[offset:offset+count])
    binary=b''.join(chunks)
    assert len(binary)==signature[0] and sha256(binary).hexdigest()==signature[1]
    return binary


def counts(left,right,arrays_only):
    checked=0
    for field in dir(left):
        if field.startswith('_') or 'path' in field:
            continue
        a,b=getattr(left,field),getattr(right,field)
        if isinstance(a,np.ndarray) and a.dtype.kind in 'biuf':
            assert np.array_equal(a,b),field
        elif not arrays_only and isinstance(a,(float,int)):
            assert a==b,field
        else:
            continue
        checked+=1
    return checked


def run(source,out):
    sys.path.insert(0,str(source.resolve()))
    from sim import cases, panel
    from sim.scene import compile_model, mj
    assert mj.__version__=='4.2.0'
    raw=(COMMON/'fixtures.js').read_text()
    manifest=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
    assert manifest['sha']==OLD
    entries=manifest['scenes']
    assert set(entries)==set(KEYS)
    base=blob(COMMON/'arm.bin',manifest['arm'])
    records={}
    with tempfile.TemporaryDirectory() as tmp:
        model=Path(tmp)/'shared.mjb'
        for key in ('arm',*KEYS):
            if key=='arm':
                records[key]={'model_sha256':manifest['arm'][1]}
                original,_=compile_model(())
                model.write_bytes(base)
            else:
                info=entries[key]
                parts,sigma,seed=((*cases.sample(42,key),42) if key in ('dev','test')
                                  else panel.scene(key))
                assert info['sigma']==sigma and info['seed']==seed
                assert [o['name'] for o in info['objects']]==[p.name for p in parts]
                original,d=compile_model(parts)
                assert np.array_equal(d.qpos[:9],info['initial'])
                t=original.opt.timestep
                scheduled=[p for p in parts if p.release]
                for launch,p in zip(info['flights'],scheduled,strict=True):
                    b=original.body(p.name).id
                    assert b==launch['body'] and round(p.release/t)==launch['start']
                    assert round(.024/t)==launch['ticks']
                    assert launch['weight']==original.body_mass[b]*9.81
                    a=d.ximat[b].reshape(3,3)
                    u=a@(original.body_inertia[b]*a[2])*p.spin
                    q=np.r_[original.body_mass[b]*np.asarray(p.velocity),u]/(launch['ticks']*t)
                    assert np.array_equal(q,launch['force'])
                patch=blob(COMMON/(key+'.bin'),info['delta'])
                model.write_bytes(restore(base,patch,info['binary']))
                records[key]=dict(model_sha256=info['binary'][1],objects=len(parts),
                                  scheduled_pulses=len(scheduled),seed=seed,noise_m=sigma)
            browser=mj.MjModel.from_binary_path(str(model))
            metrics=dict(model_arrays=counts(original,browser,True),
                         solver_fields=counts(original.opt,browser.opt,False))
            assert metrics['model_arrays']>100 and metrics['solver_fields']>10
            assert browser.names==original.names
            records[key].update(metrics)
            print(key,metrics,flush=True)
    out.mkdir(exist_ok=True,parents=True)
    (out/'inputs.json').write_text(json.dumps(records,indent=2)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('out',type=Path)
    a=p.parse_args()
    run(a.source,a.out)
