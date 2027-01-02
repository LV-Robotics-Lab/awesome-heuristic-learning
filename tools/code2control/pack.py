"""Freeze original Python, initial states and compiled scenes for a browser run."""
import sys, json, gzip, hashlib, zipfile, io, shutil
from pathlib import Path
import numpy as np
import torch, mujoco

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/code2control'
REV = '61eff7814de4e5d4760f817ad25715b201f464ca'
sys.path.insert(0, str(HERE.parent / 'nerone'))
from pack import delta

def stamp(b):
    return [len(b), hashlib.sha256(b).hexdigest()]

def save(name, data):
    (OUT/name).write_bytes(gzip.compress(data, mtime=0))
    return stamp(data)

def main(src):
    assert mujoco.__version__ == '3.15.0'
    files = ['LICENSE', 'THIRD_PARTY.md','tasks/__init__.py','tasks/angles.py',
             'tasks/dex5.py','tasks/scenes/friction.npz']
    files += ['code2control/'+n+'.py' for n in
              ['__init__','task','errors','lookahead','observer','plant','play']]
    for task in ['balls','pen']:
        files += ['tasks/'+task+'/'+n for n in
                  ['__init__.py','task.py','open_loop.py','closed_loop.py','motions.npz']]
    files += ['tasks/balls/open_motion.npy']
    files += ['tasks/pen/'+n+'.py' for n in ['cores','poses','lookahead','estimate','open_plan']]
    files += ['tasks/bulb/'+n+'.py' for n in ['__init__','task','open_loop','closed_loop']]
    files += ['tasks/cube/'+n+'.py' for n in ['__init__','task','closed_loop','stickers','estimate','geometry','solver','cores']]
    files += ['tasks/cube/skills.npz','tasks/cube/tables.npz']
    hashes = {p:stamp((src/p).read_bytes())[1] for p in files + ['tasks/scenes/base.mjb']}
    assert hashes == json.loads((HERE/'sha256.json').read_text())
    sys.path.insert(0,str(src))
    from code2control.task import find,program,make,waiting_pose
    # Do not silently reuse compiled models from previous builds.
    import tempfile
    from tasks import dex5
    with tempfile.TemporaryDirectory() as tmp:
        dex5.SCENES=Path(tmp)
        for path in ['base.mjb','friction.npz']:
            shutil.copy(src/'tasks/scenes'/path,dex5.SCENES)
        base=None
        fixtures={'rev':REV,'scenes':{}}
        inputs={}
        for variant in ['pen','balls_40','balls_34','bulb','bulb_thin','bulb_thick','bulb_stiff','cube']:
            name=variant.split('_')[0]
            task=find(name)
            w=task.Plant(variant)
            m=w.m
            assert m.nu==44 and w.tick==.02 and m.opt.timestep==.005
            data=(dex5.SCENES/(variant+'.mjb')).read_bytes()
            if base is None:
                base=data
                fixtures['base']=save('pen.bin',base)
            else:
                offsets=[]
                for mask in ([m.geom_contype,m.geom_conaffinity] if name=='balls' else []):
                    raw=mask.tobytes()
                    assert data.count(raw)==1
                    offsets.append(data.index(raw))
                fixtures['scenes'][variant]={'binary':stamp(data),'delta':save(variant+'.bin',delta(base,data)), 'offsets':offsets}
            starts={}
            scrambles=[]
            for policy in (['closed_loop'] if name=='cube' else ['closed_loop','open_loop']):
                q=[]
                for seed in range(8):
                    p=make(program(name,policy),seed,variant)
                    pose=torch.tensor(waiting_pose(p,w.joints),dtype=torch.float32)[None]
                    g=torch.Generator().manual_seed(seed)
                    if name=='cube':
                        task(w,g)  # consumes the scramble draws before sampling the pose
                        scrambles.append(w.extra()[0].tolist())
                    q.append(task.start(w,pose,g)[0].numpy().tolist())
                starts[policy]=q
            inputs[variant]=dict(starts=starts,nq=m.nq,nv=m.nv,ngeom=m.ngeom,free=w.free,free_v=w.free_v,
                gravity=m.opt.gravity.tolist(),follow=w.follow().tolist(),own=w.own.tolist(),
                names=[m.body(i).name for i in range(m.nbody)],
                **{k:getattr(m,k).tolist() for k in ['geom_bodyid','geom_contype','geom_conaffinity',
                    'geom_friction','geom_size','jnt_range']})
            if name=='bulb':
                inputs[variant].update(qpos0=m.qpos0.tolist(),body_pos=m.body_pos.tolist(),
                    geoms={m.geom(i).name:i for i in range(m.ngeom) if m.geom(i).name})
            if name=='cube':
                from tasks.cube import stickers
                inputs[variant]['scrambles']=scrambles
                inputs[variant]['book']={n:getattr(stickers,n).tolist() for n in ['NAME','FRAME','TURN','QUAT']}
                for key in ['skills','tables']:
                    fixtures[key]=save(key+'.bin',(src/('tasks/cube/'+key+'.npz')).read_bytes())
        b=io.BytesIO()
        with zipfile.ZipFile(b,'w') as out:
            for p in files:
                if p.startswith('tasks/cube/') and p.endswith('.npz'):continue
                out.writestr(zipfile.ZipInfo(p), (src/p).read_bytes())
            out.writestr(zipfile.ZipInfo('inputs.json'),json.dumps(inputs,separators=(',',':')))
        fixtures['pack']=save('controllers.bin',b.getvalue())
        for p in ['LICENSE','THIRD_PARTY.md']:
            for directory in [HERE,OUT]:shutil.copy(src/p,directory/p)
        (OUT/'fixtures.js').write_text('export const fixtures='+json.dumps(fixtures,indent=2)+';\n')

if __name__=='__main__':
    main(Path(sys.argv[1]).resolve())
