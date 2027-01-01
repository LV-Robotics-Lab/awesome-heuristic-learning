"""Microduck in a worker. MuJoCo and CPython exchange live arrays at 200 Hz."""
import ast
from types import SimpleNamespace as NS
import json
import sys
import types
import warnings

import numpy as np
import duck_io

with open('/dance/config.json') as f:
    cfg=json.load(f)
files=cfg['files']
HOME=np.asarray(cfg['home'],float)
JOINTS=cfg['joints']
VARIED=cfg['varied']
STEPS=cfg['steps']
warnings.filterwarnings('ignore', category=SyntaxWarning)
active=None
mj=mujoco=types.ModuleType('mujoco')
mj.mjtConstraint=NS(mjCNSTR_FRICTION_DOF=NS(value=cfg['mode']))
sys.modules['mujoco']=mj
exec(compile(files['motors.py'],'motors.py','exec'))
lag_line="self.history[-1 - lag]"
delay_code=files['delay.py'].replace(lag_line, "mark('delay',len(moves)+1,lag,"+lag_line+")")
exec(compile(delay_code,'delay.py','exec'))


def load(scene):
    spec=cfg['worlds'][scene]
    names=spec['names']
    m=NS(scene=scene,shape=spec['shape'],nu=spec['nu'],nbody=spec['nbody'])
    for k,x in spec['model'].items():
        setattr(m,k,np.array(x,float if k in VARIED or k=='jnt_range' else int))
    def named(kind):
        return lambda name:NS(id=names[kind].index(name))
    m.joint=named('joint')
    m.body=named('body')
    m.actuator=named('actuator')
    a=names['sensor'].index('imu_ang_vel')
    o=int(m.sensor_adr[a])
    d=NS(ctrl=np.zeros(m.nu))
    d.sensor=lambda name:NS(data=d.sensordata[o:o+3])
    motor=Motor()
    vars(motor).update(spec['motor'])
    motor.backend=Backend()
    gear=Gear()
    vars(gear).update(spec['gear'])
    for key,value in spec['params'].items():
        setattr(gear,key,NS(value=np.array(value,dtype=float)))
    gear.actuator=motor
    motor.model=gear
    b=Servo()
    for k,v in spec['bam'].items():
        if k in spec['arrays']:v=np.array(v,dtype=str if k=='actuator' else int if k.endswith('indexes') else float)
        setattr(b,k,v)
    b.mujoco_model=m
    b.mujoco_data=d
    b.model=gear
    return m,d,b,spec['motorNames'],[getattr(m,k).copy() for k in VARIED]


def io(m,d,op,*inputs):
    payload=np.concatenate((m.dof_frictionloss,m.dof_damping,*inputs),dtype=np.float64)
    result=np.asarray(duck_io.move(m.scene,op,payload).to_py(),dtype=np.float64)
    d.time=float(result[0])
    n=int(result[1])
    k=int(result[2])
    p=3
    for key,width,shape in m.shape:
        setattr(d,key,result[p:p+width].reshape(shape))
        p+=width
    d.efc_id=result[p:p+n]
    d.efc_type=result[p+n:p+2*n]
    d.efc_force=result[p+2*n:p+3*n]
    p+=3*n
    d.contact=[NS(geom1=int(result[j]),geom2=int(result[j+1]),dist=result[j+2]) for j in range(p,p+3*k,3)]


def pose(d):
    return {'t':d.time,'xyz':d.xpos.ravel().tolist(),'rot':d.xquat.ravel().tolist()}


def step(m,d):
    # Duck.stand backs the feet off the floor by 0.5 mm after its last
    # mj_forward. Copy the edited qpos back before integrating.
    io(m,d,2,d.qpos,d.ctrl)
    if visits is not None:
        moves.append(pose(d))
        mark('step',len(moves),d.time)


mj.mj_resetData=lambda m,d:io(m,d,0,m.body_mass,m.body_ipos.ravel(),m.geom_friction.ravel())
mj.mj_forward=lambda m,d:io(m,d,1,d.qpos)
mj.mj_step=step
original_update=Servo.update


def update(self):
    original_update(self)
    if visits is not None:
        mark('torque',len(moves)+1,self.mujoco_data.ctrl,self.q_target)


Servo.update=update
pollen=NS(BamCommandDelay=BamCommandDelay)
source=files['sim.py']
klass=source.index('class Duck:')
act="self.delay.command = self.targets(HOME + self.last)"
methods=source[klass:].replace(act,act+"; mark('target',self.last,self.delay.command)")
exec(compile('\n'*source[:klass].count('\n')+methods,'sim.py','exec'))


def frozen(x):
    if isinstance(x,np.ndarray):return x.tolist()
    if isinstance(x,(tuple,list,bytes)):return list(x)
    return x


def mark(name,*data):
    if visits is not None:
        visits.append([name,len(moves),*[frozen(x) for x in data]])
    return data[-1]


def instrument():
    # Wrap reads in the original byte slice. Preserve every Python operation,
    # including the complex exponent and list insertion.
    tree=ast.parse(files['boogie.py'])
    fn=tree.body[0]
    def probe(name,expression):
        return ast.Call(func=ast.Name('mark',ast.Load()),args=[ast.Constant(name),expression],keywords=[])
    take=fn.body[0].value.generators[0]
    sequence=take.iter.slice.lower
    sequence.left=probe('symbol',sequence.left)
    take.iter.slice.lower=probe('column',sequence)
    take.iter=probe('bytes',take.iter)
    labels=['pose','ankle','hip','hipL','hipR','ankleL','ankleR','head']
    names=['v','a','s','v','v','v','v','v']
    body=[]
    for node,name,field in zip(fn.body[:-1],labels,names,strict=True):
        body.extend([node,ast.Expr(probe(name,ast.Name(field,ast.Load())))])
    fn.body=body+[fn.body[-1]]
    ast.fix_missing_locations(tree)
    env={'mark':mark}
    exec(compile(tree,'boogie.py','exec'),env)
    return env['f']


traced=instrument()
plain={}
exec(compile(files['boogie.py'],'boogie.py','exec'),plain)
plain=plain['f']
visits=None
moves=[]
i=0
mode=None
fell=False


def dump(x):
    return json.dumps(x,default=lambda v:v.tolist(),separators=(',',':'),allow_nan=False)


def start(seed,option):
    global active,visits,moves,i,mode,fell
    if not 200000<=seed<200400 or option not in ('normal','hard','blind'):raise ValueError('Invalid trial')
    i=0
    mode=option
    fell=False
    visits=None
    moves=[]
    active=Duck(seed,1 if mode=='hard' else .5)
    return dump({'seed':seed,'mode':mode,'scene':active.M.scene,'tick':0,'done':False,
                 'poses':[pose(active.d)],'visits':[],'up':active.d.xmat[active.trunk][8],
                 'z':active.d.qpos[2],'vin':active.servo.model.actuator.vin,'offset':active.offset,
                 'joints':active.d.qpos[active.q_at]})


def next_frame(count,detail=True):
    global visits,moves,i,fell
    if count<1 or i>=STEPS or fell:raise ValueError('Nothing to advance')
    end=min(i+count,STEPS)
    duck=active
    while i<end:
        # Collect the full invocation for the displayed tick, including a
        # possible early fall. No recorded movement is used as policy input.
        visits=[] if detail else None
        moves=[]
        if detail:before=pose(duck.d)
        o=duck.sense()
        mark('sense',i,o)
        if mode=='blind':
            o[:6]=[0.]*6
            mark('blind',o[:6])
        action=traced(o,i) if detail else plain(o,i)
        mark('command',action)
        duck.act(action)
        fell=bool(duck.fallen)
        i+=1
        up=duck.d.xmat[duck.trunk][8]
        z=duck.d.qpos[2]
        mark('fall',up,z,fell)
        if fell:break
    return dump({'tick':i,'done':fell or i==STEPS,'fell':fell,'up':up,'z':z,
                 'poses':[before,*moves] if detail else [pose(duck.d)],'visits':visits,
                 'joints':duck.d.qpos[duck.q_at],'qpos':duck.d.qpos,'ctrl':duck.d.ctrl,'action':action})
