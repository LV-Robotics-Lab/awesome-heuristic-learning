"""NumPy views backed by a packet shared with the active MuJoCo WASM world."""
import ast
import copy
import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace
import js
import numpy as np

calls=[]


def encode(data):
    return json.dumps(data,separators=(',',':'),allow_nan=False,default=lambda x:x.item())


def entered(name):
    parts=[name]
    f=sys._getframe(2)
    while f:
        c=f.f_code
        if c.co_filename in ('run.py','walk.py'):
            parts.append('run.py' if c.co_name=='_episode' else c.co_filename if c.co_name=='<module>' else c.co_name)
        f=f.f_back
    p=' › '.join(reversed(parts))
    if calls and calls[-1][0]==p:
        calls[-1][1]+=1
    else:
        calls.append([p,1])


class Contact:
    def __init__(self,data,n):
        self.geom2=data[:n,0].astype(np.int32)
        self.dist=data[:n,1]
        self.pos=data[:n,2:5]

    def __iter__(self):
        return (SimpleNamespace(dist=x) for x in self.dist)


class MjModel:
    @classmethod
    def from_xml_path(cls,path):
        entered('MjModel.from_xml_path')
        if not path.endswith('/'+meta['folder']+'/scene.xml'):
            raise ValueError('Wrong scene')
        return cls()

    def __init__(self):
        self.nv,self.nq,self.nu,self.nb=(meta[k] for k in ('nv','nq','nu','nb'))
        self.nkey=meta['nkey']
        for k in ('jnt_qposadr','jnt_dofadr','geom_bodyid','actuator_trnid',
                  'actuator_forcelimited','actuator_biastype','actuator_gaintype'):
            setattr(self,k,np.array(meta[k],dtype=np.int32))
        for k in ('body_mass','actuator_gainprm','actuator_biasprm','actuator_ctrlrange','actuator_forcerange'):
            setattr(self,k,np.array(meta[k],dtype=float))
        for k in ('actuator_trnid','actuator_gainprm','actuator_biasprm','actuator_ctrlrange','actuator_forcerange'):
            a=getattr(self,k)
            a.shape=(self.nu,-1)

    def joint(self,i):
        return SimpleNamespace(name=meta['joints'][i])


class MjData:
    def __init__(self,m):
        entered('MjData')
        self.m=m
        self.array=np.zeros(meta['count'])
        self.layout=SimpleNamespace(**meta['layout'])
        for key,n in [('qpos',m.nq),('qvel',m.nv),('ctrl',m.nu),('qfrc_bias',m.nv),('xmat',9*m.nb)]:
            start=meta['layout'][key]
            setattr(self,key,self.array[start:start+n])
        for key,n in [('subtree_com',3),('xpos',3),('xfrc_applied',6)]:
            start=meta['layout'][key]
            setattr(self,key,self.array[start:start+n*m.nb].reshape(m.nb,n))
        self._contacts=self.array[self.layout.contact:self.layout.initial].reshape(-1,5)
        self.time=0.
        self.forward_count=0
        self.reset(-1)

    def reset(self,key):
        names=['actuator_gainprm','actuator_biasprm','actuator_biastype','actuator_gaintype',
               'actuator_forcelimited','actuator_ctrlrange']
        js.morphReset(encode({k:getattr(self.m,k).ravel().tolist() for k in names}),key,self.array)

    def refresh(self,op):
        self.ncon=js.morphExec(op,self.array)
        self.contact=Contact(self._contacts,self.ncon)
        self.time=float(self.array[self.layout.time])


def mj_resetDataKeyframe(m,d,key):
    entered('mj_resetDataKeyframe')
    d.reset(key)


def mj_forward(m,d):
    entered('mj_forward')
    if not d.forward_count and not m.nkey:
        # MjData was created before run.py changes its motor arrays.
        offsets=d.qpos.copy(),d.qvel.copy()
        d.reset(-1)
        d.qpos[:],d.qvel[:]=offsets
    d.forward_count+=1
    d.refresh('init')


def mj_step1(m,d):
    entered('mj_step1')
    d.refresh('before')


def mj_step2(m,d):
    entered('mj_step2')
    js.morphExec('after',d.array)
    d.time=float(d.array[d.layout.time])


def mj_fullM(m,d,H):
    entered('mj_fullM')
    js.morphExec('M',d.array)
    H[:]=d.array[d.layout.answer:].reshape(m.nv,m.nv)


def mj_differentiatePos(m,e,dt,current,anchor):
    entered('mj_differentiatePos')
    if dt!=1 or current is not live.qpos:
        raise ValueError('Unexpected pose request')
    l=live.layout
    live.array[l.initial:l.point]=anchor
    js.morphExec('diff',live.array)
    e[:]=live.array[l.answer:l.answer+m.nv]


def mj_jac(m,d,J,rotation,p,b):
    entered('mj_jac')
    l=d.layout
    d.array[l.point:l.point+3]=p
    # The original program discards the angular Jacobian immediately.
    js.morphExec('jac',d.array,int(b))
    J[:]=d.array[l.answer:l.answer+3*m.nv].reshape(3,m.nv)


module=ModuleType('mujoco')
for name in ['MjModel','MjData','mj_resetDataKeyframe','mj_forward','mj_step1','mj_step2',
             'mj_fullM','mj_differentiatePos','mj_jac']:
    setattr(module,name,globals()[name])
sys.modules['mujoco']=module


def prepare(text):
    global programs
    programs=json.loads(text)
    return encode(sorted(programs))


def setup(model_text,cfg_text):
    global meta,live,ctrl,stream
    if stream is not None:
        stream.close()
    calls.clear()
    meta=json.loads(model_text)
    cfg=json.loads(cfg_text)
    # Keep the imported constants and original loader. Exclude CLI and viewer.
    raw=ast.parse(programs['run.py'],'run.py')
    body=ast.Module(body=[n for n in raw.body if not isinstance(n,ast.If)],type_ignores=[])
    ns=dict(__file__='/program/run.py',__name__='headless')
    exec(compile(body,'run.py','exec'),ns)
    robot=cfg['robot']
    extended=robot not in ns['ROBOTS']
    if extended:
        if robot not in ('a1','go1'):
            raise ValueError('Unsupported external model')
        ns['ROBOTS'][robot]=(meta['folder'],.8,{})
    calls.clear()
    walk=ast.parse(programs['walk.py'],'walk.py')
    exp=next(c for c in ast.walk(walk) if isinstance(c,ast.Call) and c.lineno==3 and
             isinstance(c.func,ast.Name) and c.func.id=='exp')
    exp.func=ast.copy_location(ast.Name(id='_decode',ctx=ast.Load()),exp.func)
    def decode(values):
        entered('numpy.exp')
        return np.exp(values)
    space=dict(_decode=decode)
    exec(compile(walk,'walk.py','exec'),space)
    decoder=calls.copy()
    calls.clear()
    params=[float(space[k]) for k in 'GKORUkjyz']
    load=ns['load']
    m,d,limit,motor,speed=load(robot,Path('/menagerie'))
    live=d
    if not d.ncon or not len(limit):
        raise ValueError('No initial support')
    anchor=d.subtree_com[1].copy()
    mass=m.body_mass.sum()
    ctrl=prepare_trace(raw,walk,ns,space)
    args=SimpleNamespace(shove=cfg['shove'],seconds=cfg['seconds'])
    stream=ctrl(m,d,limit,motor,speed,args,mass,anchor[2],space,None)
    loaded=calls.copy()
    calls.clear()
    return encode(dict(mass=mass,speed=speed,height=anchor[2],start=d.qpos.tolist(),center=anchor.tolist(),
        params=params,motor=motor.tolist(),nv=m.nv,limit=limit.tolist(),dt=meta['dt'],
        points=d.contact.pos.tolist(),geom2=d.contact.geom2.tolist(),active=d.ncon,
        lower=d.forward_count,calls=loaded,decoder=decoder,extension=extended))


stream=None
