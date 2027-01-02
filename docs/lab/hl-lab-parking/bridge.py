"""Run the pinned policy and V3 evaluator against our bindings to Chrono."""
from pathlib import Path
from types import ModuleType, SimpleNamespace
from zipfile import ZipFile
import sys, json, math, js, hashlib

def bind(name):
    mod = sys.modules[name] = ModuleType(name)
    return mod

def load(z, path, digest):
    code = z.read('work/'+path)
    assert hashlib.sha256(code).hexdigest() == digest
    return code.decode()

# Read only the two audited plaintext programs. Never execute an archive loader.
with ZipFile('/session.zip') as z:
    source = {
        'first':load(z,'candidate.py','82d875b60a5cd936862a0f0c2202739232eb161743a6f88bbfb85a098d86647f'),
        'final':load(z,'combined.py','d5fb1a46d3eb08d2bd8c84794f1d8776e8d7e69072c6a0edc9403f5733cee515'),
        'judge':load(z,'parking.py','a138131abb51991d21a01db1b84eb046c6a267b0aaafb20ddb0d079117de0714'),
        'engine':load(z,'vehicle.py','512f8917ce003b72aba871ed062f6dc7370e24d0113b4f2d58b8fca5b754ac49')
    }
    for key,path in [('packed1','round1/freeze/nominal/policy.py'),('packed2','freeze/nominal/policy.py')]:
        source[key]=z.read('work/'+path).decode()

bind('preview').sample=lambda env: None
judge=bind('parking')
exec(compile(source['judge'],'parking.py','exec'),vars(judge))
# Reuse the upstream driver command, including idle creep, direction and brake fade.
bind('pychrono').vehicle=bind('pychrono.vehicle')
vehicle=bind('vehicle')
exec(compile(source['engine'],'vehicle.py','exec'),vars(vehicle))
sim=js.park
assert vehicle.TICKS==50 and vehicle.SUBSTEP==.002

class Sedan:
    def __init__(self,x,y,yaw,cars,parts):
        if not sim.init(x,y,yaw):
            raise ValueError('Missing collision hull')
        for dims in parts[1:]:
            sim.mirror(*dims)
        for i,bounds in enumerate(cars):
            sim.blocker(*bounds,int(i%len(parts)!=0))
        self.gear=1
        self.inputs=SimpleNamespace()
        self.transmission=SimpleNamespace(DriveMode_FORWARD=1, DriveMode_REVERSE=-1, SetDriveMode=sim.change)
        self.car=SimpleNamespace(GetSpeed=sim.speed)
        self.command(0.,0.,1.,1)
        for _ in range(300):
            if self.tick():
                raise ValueError('Contact while settling')

    def command(self,*args):
        native_binding.command(self,*args)
        inp=self.inputs
        sim.command(inp.m_steering,inp.m_throttle,inp.m_braking)
        self.substeps=0

    def tick(self):
        self.substeps+=1
        return sim.advance()>0

    def velocity(self):
        return tuple(sim.velocity().to_py())

    def state(self):
        return tuple(sim.state().to_py())

    def pose(self):
        return tuple(sim.pose().to_py())

native_binding=vehicle.Sedan
vehicle.Sedan=Sedan
def observe_call(name,fn):
    def measured(*args,**kwargs):
        owner=[]
        f=sys._getframe(1)
        while f and f.f_code.co_filename in ('policy.py','parking.py'):
            owner.insert(0,f.f_code.co_name)
            f=f.f_back
        path=' › '.join(owner+[name])
        if calls and calls[-1]['path']==path:
            calls[-1]['n']+=1
        else:
            calls.append(dict(path=path,n=1))
        return fn(*args,**kwargs)
    return measured

# Keep the environment and grader untouched. Count each sampled envelope.
gaps=[]
original_metrics=judge.metrics
def measured_metrics(*args):
    m,gap,outer=original_metrics(*args)
    gaps.append(gap)
    return m,gap,outer
judge.metrics=measured_metrics

def start(settings):
    global env,policy,calls
    config=json.loads(settings)
    policy={}
    exec(compile(source[config['version']],'policy.py','exec'),policy)
    calls=[]
    for name in ('plan','setup','pedals','reverse','choose','route','escape','straight','steer'):
        if name in policy:
            policy[name]=observe_call(name,policy[name])
    pose=config['pose']
    gaps.clear()
    env=judge.Env(pose=pose)
    return capture()

def capture():
    bounds=judge.bounds(env.state)
    x,y,c,s,a,b=bounds
    return dict(state=env.state,step=env.steps,gear=env.engine.gear,steer=env.steering,
        bodies=list(sim.bodies().to_py()),shifts=env.shifts,hold=env.hold,status=env.status,
        minGap=env.min_gap_m,gap=gaps[-1],curb=y-b,front=env.length-x-a,rear=x-a,
        gas=env.engine.inputs.m_throttle,brake=env.engine.inputs.m_braking)

def advance():
    calls.clear()
    try:
        action=policy['act'](env.observe())
    except (ValueError,ArithmeticError,StopIteration) as exc:
        return json.dumps(dict(failure=type(exc).__name__,snapshot=capture()))
    # Python suspends the live generators on the exact yield expression.
    chain=[]
    gen=policy['run']
    while gen is not None:
        f=gen.gi_frame
        chain.append([f.f_code.co_name,f.f_lineno])
        gen=gen.gi_yieldfrom
    gaps.clear()
    _,status=env.step(action)
    engine=env.engine
    return json.dumps(dict(action=action,chain=chain,calls=calls,steps=engine.substeps,
        checks=len(gaps),snapshot=capture(),quality=env.quality() if status!='running' else None),
        allow_nan=False)

def initialize(settings):
    return json.dumps(start(settings),allow_nan=False)
