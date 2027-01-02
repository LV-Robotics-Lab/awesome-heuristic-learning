# Browser adaptation of Code2Control by Ropeway. See LICENSE and THIRD_PARTY.md.
# Only the digest-pinned archive is loaded. Controllers run inside this worker.
import js, json, sys, types, math, zipfile
from pathlib import Path
from types import SimpleNamespace as NS
import numpy as np

ROOT = Path('/c2')
with zipfile.ZipFile('/c2.zip') as data:
    data.extractall(ROOT)
sys.path.insert(0, str(ROOT))
sys.modules['torch'] = types.ModuleType('torch')  # Only used to sample the initial states offline.
mj = sys.modules['mujoco'] = types.ModuleType('mujoco')
mj.mjtGeom = mj.mjtJoint = mj.mjtEq = None
from code2control.task import find, program, make
from code2control.errors import WORLDS
from code2control.lookahead import LookAhead
from tasks.dex5 import Dex5
from tasks.balls.closed_loop import Sim

def f64(a):
    return np.ascontiguousarray(a, dtype=np.float64)

def diff(m, v, dt, p, q):
    js.c2diff(v,dt,f64(p),f64(q))

def integrate(m, q, v, dt):
    js.c2integrate(q,f64(v),dt)

def forward(m, d):
    js.c2palm(d.qpos,d.xpos,d.xmat)

mj.mj_differentiatePos = diff
mj.mj_integratePos = integrate
mj.mj_forward = forward
mj.mju_axisAngle2Quat = js.c2quat
mj.mju_quat2Mat = js.c2rot

def init(self, variant):
    self.variant=variant
    p=meta[variant]
    self.free,self.free_v,self.own=p['free'],p['free_v'],np.array(p['own'])
    self.m=m=NS(nq=p['nq'],nv=p['nv'],ngeom=p['ngeom'],opt=NS(gravity=np.array(p['gravity'])),
                body=lambda i:NS(name=p['names'][i]))
    for key in ['geom_bodyid','geom_contype','geom_conaffinity','geom_friction','geom_size','jnt_range']:
        setattr(m,key,np.array(p[key]))
    self.d=NS(qpos=np.zeros(m.nq),xpos=np.zeros((2,3)),xmat=np.zeros((2,9)))
    self.follow=lambda:np.array(p['follow'])

Dex5.__init__=init
meta = json.loads((ROOT/'inputs.json').read_text())

def path(name):
    frame=sys._getframe(1)
    names=[name]
    while frame:
        if frame.f_code.co_filename.startswith('/c2/'):
            names.append(frame.f_code.co_qualname)
        frame=frame.f_back
    return ' › '.join(reversed(names))

def rollout(self, q, v, plan, last, friction, error):
    plan=f64(np.asarray(plan)+error)
    x=np.empty((len(plan),self.m.nq))
    vel=np.zeros(self.m.nv) if v is None else f64(v).copy()
    # The engine overwrites ctrl[::2] before the first integration step.
    # last is irrelevant to this particular 44-actuator model.
    n=js.c2roll(path('Sim.play' if isinstance(self,Sim) else 'LookAhead.roll'),
                f64(q),vel,plan,float(friction),x)
    self.steps+=4*abs(n)
    return dict(q=x,v=vel,fell=n<0)

def roll(self,q,v,plan,last=None,extra=None,friction=1.,error=0.):
    assert extra is None
    return rollout(self,q,v,plan,last,friction,error)

LookAhead.roll=roll
Sim.play=rollout

# The pins below are executed statements in Policy.act, not timed captions.
# Insert a suspension *after* each statement, preserving its branch and result.
PROBES={
 ('balls','closed_loop'):{
   251:'n',266:'q[24]',272:'int(self.held)',274:'len(self.bank)',
   277:'min(x[24],x[31])',288:'self.ph',293:'self.job[0]',296:'self.f',298:'u[0]'},
 ('pen','closed_loop'):{
   397:'now',399:'A.steps',404:'o.late',406:'s[24]',408:'self.p.m',
   409:'self.j[0]',410:'u[0]',411:'len(o.U)'},
 ('balls','open_loop'):{23:'k',24:'self.k'},
 ('pen','open_loop'):{21:'len(self.commands)',22:'self.k'},
}

def instrument(module,name,policy):
    file=Path(module.__file__)
    raw=file.read_text()
    cls=module.Policy
    if not hasattr(cls,'_original'):
        cls._original=cls.act
    begin=cls._original.__code__.co_firstlineno
    lines=raw.splitlines()
    code=['\n'*(begin-2),'class Policy:\n']
    probes=PROBES[name,policy]
    for idx,line in enumerate(lines[begin-1:],begin):
        if line.strip() and not line.startswith('        ') and idx>begin:
            break
        if idx in probes:
            line+=f'; yield ({idx},float({probes[idx]}))'
        code.append(line+'\n')
    ns={}
    exec(compile(''.join(code),str(file),'exec'),module.__dict__,ns)
    cls.act=ns['Policy'].act
    # Report actual helper entries. C++ physics calls inside a simulated
    # plan are counted by the solver adapter, not by this wrapper.
    def wrap(fn):
        def logged(*args,**kw):
            js.c2enter(path(fn.__qualname__))
            return fn(*args,**kw)
        return logged
    for obj in (cls,getattr(module,'Motion',None),getattr(module,'Eyes',None),getattr(module,'Cores',None)):
        if obj is None or '_logged' in vars(obj):continue
        obj._logged=True
        for key in ('move','watch','look','follows','estimate','state','replay','measure','rotation',
                    'catch','pose','way','react','step','guess','J','place','see','now','sent','until','give'):
            if hasattr(obj,key):setattr(obj,key,wrap(getattr(obj,key)))
        if obj is getattr(module,'Motion',None) and hasattr(obj,'act'):obj.act=wrap(obj.act)
    if name=='pen' and policy=='open_loop':
        raw+='\n# open_plan.py\n'+(file.parent/'open_plan.py').read_text()
    if name=='balls' and policy=='open_loop':
        raw+='\n# open_motion.npy (rad)\nTABLE = '+repr(module.TABLE.tolist())
    return dict(raw=raw,lines=[[i,lines[i-1].strip()] for i in probes])

def begin(skill,policy,world,seed):
    global w,g,p,errors,it,k,pen
    pen=skill=='pen'
    name='pen' if pen else 'balls'
    task=find(name)
    cls=program(name,policy)
    spec=instrument(sys.modules[cls.__module__],name,policy)
    w=task.Plant(skill)
    g=task(w,None)
    errors=WORLDS[world](w,seed)
    p=make(cls,seed,skill)
    w.d.qpos[:]=meta[skill]['starts'][policy][seed]
    g.begin()
    with np.load(ROOT/'tasks/scenes/friction.npz') as curve:
        spec.update(q=w.q.tolist(),friction=w.m.geom_friction.tolist(),
                    kinetic=curve['kinetic'].tolist(),extra=(curve['static']-curve['kinetic']).tolist(),
                    v0=float(curve['speed']))
    if hasattr(p,'A'):
        spec.update(types=p.A.m.geom_contype.tolist(),mask=p.A.m.geom_conaffinity.tolist())
    k=0
    it=None
    return json.dumps(spec)

def cycle():
    global k
    q=errors.see(w.q.copy())[0]
    js.c2enter(errors.see.__qualname__)
    yield 'observe',float(q[24])
    js.c2enter('Policy.act')
    u=np.asarray((yield from p.act(np.array(q))),float)
    if u.shape!=(22,) or not np.isfinite(u).all():raise ValueError('Invalid targets')
    g.commands.append(u)
    js.c2target(u)
    yield 'reply',float(u[0])
    ctrl=f64(errors.send(u))
    js.c2enter(errors.send.__qualname__)
    js.c2command(ctrl)
    yield 'send',float(ctrl[0])
    for j in range(4):
        js.c2step(w.q)
        if g.each:
            js.c2enter('Task.each')
            g.each()
        yield 'step',j+1
    w.touching=js.c2touch
    js.c2enter('Task.tick')
    over=g.tick(k)
    k+=1
    j=float(abs(g.swept)/math.tau if pen else g.rule.turns)
    done=bool(over or k>=g.ticks)
    yield 'tick',[j,bool(g.fell),False if pen else bool(g.rule.stalled)]
    if done:
        js.c2enter('Task.result')
        yield 'result',g.result()
    return done

def resume():
    global it
    if it is None:it=cycle()
    try:return json.dumps(next(it))
    except StopIteration as end:
        it=None
        return 'true' if end.value else 'false'
