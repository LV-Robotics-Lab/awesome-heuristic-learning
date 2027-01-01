"""Frozen source adapter. All state stays inside this browser's physics worker."""
import contextlib, enum, json, math, sys, types
from dataclasses import asdict
from types import SimpleNamespace as NS

import numpy as np
import duck_io

sys.path.insert(0, '/duck')
from motors import Gear, Motor, Backend
with open('/duck/config.json') as stream:
    config=json.load(stream)


class Warning(enum.IntEnum):
    mjWARN_INERTIA=0
    mjWARN_CONTACTFULL=1
    mjWARN_CNSTRFULL=2
    mjWARN_BADQPOS=3
    mjWARN_BADQVEL=4
    mjWARN_BADQACC=5
    mjWARN_BADCTRL=6


def name2id(m,k,name):
    try:
        return m.names[k].index(name)
    except ValueError:
        return -1


def force(m,d,i,out):
    out[:]=d.contact[i].force


def io(m,d,op,*vectors):
    x=np.concatenate((m.dof_frictionloss,m.dof_damping,*vectors),dtype=np.float64)
    a=duck_io.advance(d.side,op,x).to_py()
    a=np.asarray(a,dtype=np.float64)
    d.time=float(a[0])
    d.nefc=n=int(a[1])
    d.ncon=k=int(a[2])
    if not hasattr(d,'warning'):
        d.warning=[NS(number=0) for _ in range(7)]
    for i in range(7):
        d.warning[i].number=int(a[3+i])
    p=10
    for name,width,shape in m.shape:
        setattr(d,name,a[p:p+width].reshape(shape))
        p+=width
    d.efc_id=a[p:p+n]
    d.efc_type=a[p+n:p+2*n]
    d.efc_force=a[p+2*n:p+3*n]
    p+=3*n
    d.contact=[NS(geom1=int(a[j]),geom2=int(a[j+1]),force=a[j+2:j+8]) for j in range(p,p+8*k,8)]


def reset(m,d,index):
    io(m,d,0,[index])


def forward(m,d):
    io(m,d,1,d.ctrl,d.qpos)


def advance(m,d):
    io(m,d,2,d.ctrl)
    if showing:
        active.moves.append({
            'at':len(active.lines),'pose':pose(d),
            'lag':active.lag,'torque':active.bam.last_torque.tolist(),
            'target':active.bam.q_target.tolist(),'volts':active.bam.last_vin_eff
        })


mj=types.ModuleType('mujoco')
mj.mjtObj=NS(**{'mjOBJ_'+k.upper():k for k in ('joint','key','sensor','site','geom','body')})
mj.mjtWarning=Warning
mj.mjtConstraint=NS(mjCNSTR_FRICTION_DOF=NS(value=1))
mj.mj_name2id=name2id
mj.mj_contactForce=force
mj.mj_resetDataKeyframe=reset
mj.mj_forward=forward
mj.mj_step=advance
sys.modules['mujoco']=mj

from duck_lab import bam_ctrl, sensors
from duck_lab.v2 import spec, worker, verifier


def build(world):
    # Native compilation resolves device addresses and per-motor parameter tables.
    # The MuJoCo solver and all controller/sensor arithmetic run again here.
    src=config['worlds'][env]
    m=NS(names=src['names'],shape=src['shape'],hash=src['hash'])
    m.nbody=len(m.names['body'])
    m.ngeom=len(m.names['geom'])
    m.geom=lambda i:NS(name=m.names['geom'][i])
    for key,value in src['model'].items():
        setattr(m,key,np.array(value,dtype=float if key in ('dof_damping','dof_frictionloss','jnt_range') else int))
    d=NS(ctrl=np.zeros(15),side=active.side)
    motor=Motor()
    vars(motor).update(src['motor'])
    motor.backend=Backend()
    gear=Gear()
    vars(gear).update(src['gear'])
    for key,value in src['params'].items():
        setattr(gear,key,NS(value=np.array(value,dtype=float)))
    gear.actuator=motor
    motor.model=gear
    b=bam_ctrl.MicroduckBamController.__new__(bam_ctrl.MicroduckBamController)
    for key,value in src['bam'].items():
        if key in src['arrays']:
            value=np.array(value,dtype=(str if key=='actuator' else int if key.endswith('indexes') else float))
        setattr(b,key,value)
    b.mujoco_model=m
    b.mujoco_data=d
    b.model=gear
    active.bam=b
    return m,d,b,b.actuator


def pose(d):
    return {'time':d.time,'body':d.xpos.ravel().tolist(),'quat':d.xquat.ravel().tolist()}


def dump(x):
    return json.dumps(x,separators=(',',':'),allow_nan=False,default=lambda item:item.tolist())


class Process:
    def __init__(self,code):
        self.code=code
        self.mem={}

    def load(self):
        self.action=worker.load_step(self.code)
        if showing:
            for fn in self.action.__globals__.values():
                if hasattr(fn,'__code__') and fn.__code__.co_filename==worker.CODE_FILENAME:
                    listen(fn.__code__)

    def step(self,obs):
        action=self.action(worker.RobotObs.from_wire(obs),self.mem)
        a=np.asarray(action,dtype=np.float64)
        if a.shape!=(15,) or not np.isfinite(a).all():
            raise ValueError('Invalid pinned controller output')
        return a.tolist()


@contextlib.contextmanager
def local(policy,skill,timeout):
    yield Process(policy)


verifier.build_mujoco_world=build
verifier.model_sha256=lambda m,w:m.hash
verifier._policy_process=local

# Actual line / call events. Only the selected, hash-checked sources are traced.
mon=sys.monitoring
tool=4
mon.use_tool_id(tool,'duck_lab')
events=mon.events
files={'controller.py':'controller','sensors.py':'sensors','bam_ctrl.py':'bam_ctrl',
       'verifier.py':'v2/verifier','worker.py':'v2/worker','motors.py':'motors'}
showing=False
active=None
catalog=[]
refs={}


def listen(code):
    # Code objects with identical instructions can compare equal, including
    # helpers shared by both files. Arm every new object, even on a repeated seed.
    if code not in refs:
        key=files[code.co_filename.rsplit('/',1)[-1]]
        refs[code]=len(catalog)
        catalog.append([key,code.co_qualname,code.co_firstlineno])
    mon.set_local_events(tool,code,events.PY_START|events.LINE|events.PY_RETURN)
    for nested in code.co_consts:
        if isinstance(nested,types.CodeType):
            listen(nested)


def start_call(code,offset):
    if showing:
        active.stack.append(refs[code])
        active.calls.append([len(active.lines),len(active.stack)-1,refs[code]])


def line(code,n):
    if showing:
        active.lines.append(1000*refs[code]+n)


def end_call(code,offset,out):
    if not showing:return
    active.stack.pop()
    if code.co_name=='step' and code.co_filename==worker.CODE_FILENAME:
        values=sys._getframe(1).f_locals
        active.values={k:float(values[k]) for k in ('pitch','roll','yaw_rate','stride','tip','amp','sway','steer','vel_now','t','v')
                       if k in values and isinstance(values[k],(float,int,np.number))}
    elif code.co_name=='read_external':
        active.truth_pose=[out.true_pitch_deg,out.true_roll_deg,out.true_tilt_deg]
    elif code.co_name=='apply' and code.co_filename.endswith('bam_ctrl.py'):
        active.lag=int(sys._getframe(1).f_locals['lag'])


mon.register_callback(tool,events.PY_START,start_call)
mon.register_callback(tool,events.LINE,line)
mon.register_callback(tool,events.PY_RETURN,end_call)


def listen_common():
    for fn in (sensors.SensorReader.read_onboard,sensors.SensorReader.read_external,
               worker.RobotObs.from_wire,bam_ctrl.BamCommandDelay.set_command,bam_ctrl.BamCommandDelay.apply,
               bam_ctrl.MicroduckBamController.update,bam_ctrl.MicroduckBamController.encoder_qpos,
               bam_ctrl.MicroduckBamController.encoder_qvel,Gear.compute_frictions,Motor.compute_control,
               Motor.compute_torque,verifier._judge_walk,verifier._judge_ground_pick,
               verifier._judge_sit_stand,verifier.judge,verifier._criterion,verifier._posture):
        listen(fn.__code__)


class Run:
    def __init__(self,side,job,test,seed):
        self.side=side
        self.done=False
        name='/'.join((env,job,'repair' if side else 'frozen'))
        t=next(t for t in spec.exam_tests(job) if t.test_id==test)
        self.runner=verifier.simulate(config['programs'][name],job,t,spec.resolve_env(env),seed)

    def advance(self):
        global active
        active=self
        self.stack=[]
        self.calls=[]
        self.lines=[]
        self.moves=[]
        self.values={}
        self.lag=None
        try:
            state=next(self.runner)
        except StopIteration as end:
            self.done=True
            episode=end.value
            verdict=asdict(verifier.judge(episode))
            packet={'verdict':verdict}
            if auditing:
                packet.update(q=episode.sim_only['qpos'],cmd=episode.trace['cmd'],
                              g=episode.trace['proj_gravity'],gyro=episode.trace['gyro'],
                              volts=episode.trace['bus_V'])
        else:
            if not showing:
                return None
            data=state['data']
            packet={'pose':pose(data) if not self.moves else self.moves[-1]['pose'],
                    'truth':{k:v[-1] for k,v in state['truth'].items()},
                    'peak':state['peak_head_force'],'angles':self.truth_pose}
            if self.moves:
                packet.update(obs=state['obs'],cmd=state['cmd'].tolist(),
                              ticks=self.moves,values=self.values)
        if showing:
            packet.update(lines=self.lines,calls=self.calls)
        return packet


def reset_game(name,job,test,seed,trace,audit):
    global env,runs,showing,auditing
    if name not in config['worlds'] or job not in spec.SKILLS or seed not in spec.HIDDEN_SEEDS:
        raise ValueError('Unknown task')
    env=name
    showing=trace
    auditing=audit
    if showing:
        listen_common()
    runs=[Run(i,job,test,seed) for i in range(2)]
    first=[r.advance() for r in runs]
    return dump({'first':first,'catalog':catalog})


def step_game(count):
    old=len(catalog)
    frames=[]
    for _ in range(min(512,int(count))):
        if all(r.done for r in runs):break
        pair=[None if r.done else r.advance() for r in runs]
        if showing or any(pair):frames.append(pair)
    return dump({'catalog':catalog[old:],'frames':frames,'done':all(r.done for r in runs)})

