"""Package only the permitted initial scene and sensor inputs for the PiPER extension."""
import argparse
from collections import Counter
import json
from pathlib import Path
import random
import struct
import subprocess
import sys
from unittest.mock import patch

import numpy as np
import mujoco as mj

SRC = '985953a4f1f403c8e893fa203302fc8a11a592f0'
BASE = '3887a7df8eb57c78dc201614e3feb0b73075d23f'
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'tools/jepa2265'))
from scene_files import Visuals, encode, observe_xml, reduce, save, sha, write_model
from pack import check


def inputs(src):
    """Check both repositories and recover both frozen splits."""
    for path, revision in ((src, SRC), (src/'external/2265', BASE)):
        at = subprocess.check_output(['git','-C',str(path),'rev-parse','HEAD'], text=True)
        if at.strip() != revision:
            raise ValueError(f'Expected {revision} at {path}')
        subprocess.run(['git','-C',str(path),'diff','--quiet','HEAD','--'],check=True)
    check(src/'external/2265')
    assert mj.__version__ == '4.2.0' and np.__version__ == '2.6.0'
    sys.path.insert(0,str(src))
    from motion import bench, build
    from goal_jepa import evaluate
    for f, b in build.make().items():
        assert (src/'motion'/f).read_bytes()==b
    first=bench.load(bench.DATA)
    second=evaluate.load(evaluate.RESULTS)
    from goal_jepa import confirm
    third=confirm.load(confirm.FOLDER)
    rows={str(i):c for i,c in enumerate(first) if c['kind']!='legacy'}
    rows.update({'g'+str(i):dict(c,kind='goal') for i,c in enumerate(second)})
    rows.update({'c'+str(i):dict(c,kind='check') for i,c in enumerate(third)})
    assert Counter(c['kind'] for c in rows.values())==dict(velocity=24,preload=24,impact=24,photo=48,goal=192,check=96)
    return rows


def photograph(case):
    """Record a native independent prompt photo before the seeded sensor noise.

    Restoring the noise in NumPy makes it possible to store the photo losslessly
    while using a few kilobytes per trial. Verify every pixel against Scene.see.
    """
    from goal_jepa import sim
    original=mj.Renderer.render
    frames=[]
    def observe(self,*args,**kwargs):
        rgb=original(self,*args,**kwargs)
        frames.append(rgb.copy())
        return rgb
    with patch.object(mj.Renderer,'render',observe):
        photo=sim.photograph(case)
    assert len(frames)==1 and frames[0].shape==(240,320,3)
    noise=np.random.default_rng(case['camera_seed']).integers(-1,2,photo.shape,dtype=np.int16)
    np.testing.assert_array_equal(photo,np.clip(frames[0]+noise,0,255).astype(np.uint8))
    return frames[0],photo


def histories(rig,case):
    """Use the released optics, randomization, initial state and no future pixels."""
    if 'rail' not in case:
        return [],b''
    states=[]
    source=rig.clip
    def record(state,seed):
        x,v,b=np.linalg.solve(rig.step_matrix@rig.step_matrix,state)
        states.append([x/1000,v/1000,b/1000])
        return source(state,seed)
    with patch.object(rig,'clip',record):
        pair=rig.twins(case['kind'],case['rail'])
    assert len(pair)==len(states)==2
    payload=b''
    for params,(rgb,positions,hit) in zip(states,pair,strict=True):
        m,d=rig.m,rig.d
        mj.mj_resetData(m,d)
        d.qpos[0],d.qvel[0],m.qpos_spring[0]=params
        for i,n in enumerate((0,60,60,120)):
            mj.mj_step(m,d,nstep=n)
            assert abs(1000*d.qpos[0]-positions[i])<1e-10
        payload+=rgb[:3].tobytes()
    return states,payload


def package(src, out, rows):
    from benchmark import scene
    from motion import bench, rail
    from goal_jepa import evaluate
    out.mkdir(parents=True, exist_ok=True)
    (out/'start').mkdir(exist_ok=True)
    files={}
    def deliver(name,data):
        (out/name).write_bytes(data)
        files[name]=sha(data)
    raw=(src/'policy_src.py').read_text()
    # These are the two substitutions made by motion.bench.agents().
    base=raw.replace('def policy():','def policy(columns,shift):').replace(
        'P(v+90*j-135-75j','P(v+90*columns[j]+shift-135-75j')
    assert base!=raw and '90*columns[j]' in base
    deliver('template.py',base.encode())
    deliver('rail.xml',rail.XML.encode())
    for f in ['LICENSE','controller.py','motion/compact.py','goal_jepa/weights.npz',
              'goal_jepa/model.py','goal_jepa/adaptive.py','goal_jepa/camera.py','motion/weights.json']:
        deliver(Path(f).name,(src/f).read_bytes())
    # Fit the author's linear controls and mean RGB templates on training data only.
    _,_,line,clipped=bench.predictors()
    with np.load(evaluate.TRAIN/'transitions.npz',allow_pickle=False) as d:
        y=d['y'][np.arange(len(d['slot'])),d['slot']]
        means=np.stack([y[d['letter']==i].mean(0) for i in range(4)])
    deliver('fits.json',encode(dict(line=line.tolist(),clipped=clipped.tolist(),means=means.tolist())))
    scene._MODEL_CACHE.clear()
    models={}
    mesh=Visuals()
    rig=rail.Rail()
    manifest={}
    catalog=[]
    try:
        for key,c in rows.items():
            row=c['scene']
            task=row['task']
            if task not in models:
                scene._MODEL_CACHE.clear()
                example,xml=observe_xml(lambda:scene.Scene(row))
                models[task]=(xml,mesh.capture(example.m,example.d))
            xml,visuals=models[task]
            e=scene.Scene(row)
            reduced=reduce(xml,e.m,e.d,True)
            metadata=dict(task=task,seed=str(row['seed']),poses={n:[p.real,p.imag,a] for n,(p,a) in e.poses.items()},
                trigger=e.trigger,shift=e.shift,from_x=getattr(e,'initial_x',None),
                rng=e.rng.getstate() if e.shift else None, mate_side=None, **visuals)
            trial=write_model(out/'start',key+'.bin',reduced,e.d,metadata)
            clean,photo=photograph(c)
            states,body=histories(rig,c)
            img=save(out/'start'/(key+'.rgb.bin'),clean.tobytes()+body)
            manifest[key]=dict(**trial,task=task,seed=str(row['seed']),kind=c['kind'],order=c['goal'],
                camera_seed=str(c['camera_seed']),photo=sha(photo.tobytes()),img=img,starts=states)
            catalog.append([key,c['kind'],task=='jepa_perturbation'])
            if len(catalog)%16==0:print(len(catalog),'starts',flush=True)
    finally:
        rig.close()
    # Reuse the original PiPER hand meshes in the adjacent five-task demo.
    old=json.loads((ROOT/'docs/lab/jepa2265/files.json').read_bytes())['mesh']
    lookup={h[0]:h for h in old['parts']}
    import gzip
    payload=gzip.decompress((ROOT/'docs/lab/jepa2265'/old['name']).read_bytes())
    assert sha(payload)==old['sha']
    for i,n,k,v,f in mesh.meshes.values():
        assert lookup[i]==[i,n,k]
        assert payload.startswith(v+f)
        payload=payload[len(v)+len(f):]
    manifest['mesh']={**old,'name':'../../jepa2265/'+old['name']}
    deliver('start/files.json',encode(manifest))
    deliver('cases.js',b'export const cases='+encode(catalog)+b';\n')
    (out/'pins.js').write_text('export const files='+json.dumps(files,indent=2)+';\n')
    print('Packaged',len(rows),'arm starts and',sum(len(c.get('starts',[])) for c in manifest.values()),'rail starts')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('--out',type=Path,default=ROOT/'docs/lab/motion')
    args=parser.parse_args()
    package(args.source.resolve(),args.out,inputs(args.source.resolve()))
