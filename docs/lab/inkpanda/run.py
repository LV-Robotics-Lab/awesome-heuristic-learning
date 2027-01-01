"""Local glue between the frozen policy, Python environment and Wasm MuJoCo."""
from pathlib import Path
from types import SimpleNamespace as NS
import sys,json
ROOT=Path('/ink')
sys.path.insert(0,str(ROOT))
import numpy as np
from PIL import Image
import mujoco as mj
import arena,quality,metrics
from dexcraft import scene
from hashlib import sha256
import gc


def packet(x):
    return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(',',':'),default=lambda v:v.tolist())


def load(settings):
    global targets, source, prior
    info=json.loads(settings)
    mj.metadata=info['model']
    scene.build_model=mj.Model
    targets=info['targets']
    b=(ROOT/'plain.py').read_bytes()
    if sha256(b).hexdigest()!='b214df86c186e7ce4b2a1f5bf2702037b917d177fcfebe7169e8bf962df361d1':
        raise RuntimeError('Changed policy')
    source=compile(b,'plain.py','exec')
    early=(ROOT/'round1/plain.py').read_bytes()
    if sha256(early).hexdigest()!='7f4ff23afb4f10438d7cc4526673fba9a3b9fe4e1c1bbf189f4546a89c65bf42':
        raise RuntimeError('Changed early policy')
    prior=compile(early,'round1/plain.py','exec')


def start(seed,key):
    meta=targets[key]
    if seed not in meta['seeds']:
        raise ValueError('Unexpected seed')
    with Image.open(ROOT/meta['file']) as file:
        target=np.array(file)
    metrics.validate_target(target,meta['cells'])
    p={'__name__':'policy'}
    exec(prior if key=='early' else source,p)
    world=arena.World(seed)
    return p,world,target,meta['cells']


def session(seed,name,mode='full'):
    p,w,target,cells=start(seed,name)
    obs=w.observe()
    ref=None
    if mode!='full':
        ref=np.fromfile(ROOT/'state.f64',dtype='<f8').reshape(-1,109)
        cmds=np.fromfile(ROOT/'commands.f64',dtype='<f8').reshape(-1,23)
    top=np.zeros(5)
    first=None
    initial=dict(seed=seed,name=name,pose=w.pose,params=w.params,initial=obs)
    def check():
        nonlocal first
        if ref is None or w.tick>=len(ref):return
        d=w.data
        delta=np.abs(np.r_[d.qpos,d.qvel,d.qfrc_bias[:23],d.qfrc_actuator[:23],d.site_xpos[w._tip],w.quality.nib_force]-ref[w.tick])
        cur=np.asarray([delta[:30].max(),delta[30:59].max(),delta[59:82].max(),delta[82:105].max(),delta[105:].max()])
        np.maximum(top,cur,out=top)
        if first is None and cur.max()>0:
            first=dict(t=w.tick,i=int(delta.argmax()),dev=float(cur.max()))
    check()
    p['reset'](target.copy())
    comparison=[] if mode=='compare' and name in ('early','revised') else None
    action_error=0.
    action_first=None
    while w.tick<arena.MAX_TICKS and not w.failed:
        if mode=='physics':
            if w.tick>=len(cmds):break
            action=cmds[w.tick]
        else:
            action=p['act'](obs)
        if action is None:break
        if ref is not None and w.tick<len(cmds):
            diff=float(np.abs(action-cmds[w.tick]).max())
            if action_first is None and diff>0:action_first=[w.tick,diff]
            action_error=max(action_error,diff)
        if comparison is not None:comparison.append(action.copy())
        obs=w.step(action.tolist())
        check()
    w.finish()
    verdict=metrics.score(w,target,cells)
    record=dict(**initial,tick=w.tick,ink=len(w.ink_points),result=verdict,last=obs,tip_mm=w.tip_height*1000)
    if comparison is not None:record['paired_commands']=comparison
    if ref is not None:
        record['diagnostics']=dict(maxStates=top,first=first,commands=action_error,firstInput=action_first)
    gc.collect()
    return packet(record)
