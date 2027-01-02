"""Export initial models, observations and command arrays. Re-run the original referee."""
import os
os.environ.update(MUJOCO_GL='disable', JAX_PLATFORMS='cpu')
from pathlib import Path
import gzip, sys, hashlib, struct, json, base64
import numpy as np
import mujoco as mj
from importlib import util
src, dest, audit = [Path(v).resolve() for v in sys.argv[1:4]]
def hashed(b): return hashlib.sha256(b).hexdigest()
assert sys.version_info[:2] == (3, 10) and np.__version__=='1.26.4' and mj.__version__=='3.3.4' and sys.flags.hash_randomization==0
sys.path.insert(0,str(src/'bench'))
import arena, run
dest.mkdir(exist_ok=True,parents=True)
audit.mkdir(exist_ok=True,parents=True)
def pack(name, payload):
    data=gzip.compress(payload,compresslevel=6,mtime=0)
    (dest/name).write_bytes(data)
    return len(data)
def dumps(d):
    return json.dumps(d,default=lambda o:o.tolist(),separators=(',',':'),allow_nan=False).encode()
def quick(env):
    return dict(q=env.world._data.qpos.copy(), v=env._current_joint_velocities.copy(),
        wait=list(env._dwell_steps_left_by_robot),
        owner=[env._robots.index(t.robot) if t.done else -1 for t in env.target_states()])
def binary(m):
    b=bytearray(mj.mj_sizeModel(m))
    mj.mj_saveModel(m,None,np.frombuffer(b,np.uint8))
    _,size,nint,nsizes,_=struct.unpack_from('<5i',b)
    assert size==8 and nsizes==2
    i=20+nint*4
    a1,a2=struct.unpack_from('<2Q',b,i)
    return bytes(b[:i])+struct.pack('<2I',a1,a2)+bytes(b[i+16:])
def raw(a):
    assert a.dtype==np.float32
    return base64.b64encode(a.tobytes()).decode()
def export(env):
    m=env.world._model
    out=arena.problem(env)
    out['limits']=[env._joint_lower_limits,env._joint_upper_limits]
    out['docking']=np.asarray(env._start_joint_config)
    out['threshold']=env._planning_config.return_to_start_joint_config_diff_threshold
    out['names']=[m.body(i).name for i in range(m.nbody)]
    out['nsite']=m.nsite
    out['boxes']=[dict(body=int(m.geom_bodyid[i]),size=m.geom_size[i],pos=m.geom_pos[i],quat=m.geom_quat[i]) for i in range(m.ngeom) if m.geom_type[i]==6]
    out['owners']=quick(env)['owner']
    out['wait']=list(env._dwell_steps_left_by_robot)
    out['kind']=env.kind
    out['arms']=list(env._robots)
    out['tapes']={}
    return out
groups={}
stats=[]
manifest=[]
for which in ['cuarms','cells','four']:
    rows={name:list(map(json.loads,(src/'results'/name/(which+'.jsonl')).read_text().splitlines())) for name in ['planner','planner_short']}
    for episode in run.SETS[which]:
        key=which+str(episode)
        for i,(name,scores) in enumerate(rows.items()):
            env=run.build(which,episode)
            saved=next(s for s in scores if s['episode']==episode)
            if not i:
                manifest.append(dict(key=key,group=which,seed=episode,kind=env.kind))
                out=export(env)
                b=binary(env.world._model)
                out['hash']=hashed(b)
                if len(b) not in groups:
                    model='model'+str(len(groups))+'.bin'
                    groups[len(b)]=(model,b)
                    print('model',model,len(b),pack(model,b),'boxes',len(out['boxes']),flush=True)
                out['model'],base=groups[len(b)]
                diff=np.bitwise_xor(np.frombuffer(b,np.uint8),np.frombuffer(base,np.uint8))
                if np.any(diff):
                    start,end=np.argmax(diff!=0),len(diff)-np.argmax(diff[::-1]!=0)
                    out['patch']=[int(start),int(end),pack(key+'.diff',diff[start:end].tobytes())]
            else:
                assert out['hash']==hashed(binary(env.world._model))
            file=run.tape_file(src/'results'/name,which,episode)
            tape=np.load(file,allow_pickle=False)['commands']
            out['tapes'][name]=raw(tape)
            checkpoints=[quick(env)]
            step=env.step
            def trace(a):
                value=step(a)
                checkpoints.append(quick(env))
                return value
            env.step=trace
            now=arena.referee(env,tape)
            del env.step
            mismatch=[k for k in run.SAME if now[k]!=saved[k]]
            record=dict(key=key,policy=name,commands=len(tape),sha256=hashed(tape.tobytes()),**now, differences=mismatch)
            stats.append(record)
            print(key,name,now['solved'],now['makespan_s'],now['home'],now['fine_steps'],out['model'],out.get('patch'),mismatch,flush=True)
            (audit/(key+'_'+name+'.json')).write_bytes(dumps(dict(record=record,checkpoints=checkpoints)))
            del env
        pack(key+'.bin',dumps(out))
        (audit/'native.json').write_bytes(dumps(stats))
        (audit/'menu.json').write_bytes(dumps(manifest))
