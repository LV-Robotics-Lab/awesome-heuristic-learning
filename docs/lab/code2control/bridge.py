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
sys.modules['torch'] = types.ModuleType('torch')  # Sampling is offline, sticker updates run in JS.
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
mj.mj_geomDistance = lambda m,d,a,b,dist,out: js.c2distance(a,b,dist)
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
    if variant.startswith('bulb'):
        m.nbody=len(p['names'])
        m.body_pos=np.array(p['body_pos'])
        m.qpos0=np.array(p['qpos0'])
        m.geom=lambda name:NS(id=p['geoms'][name])
        self.contacts=contacts
    self.follow=lambda:np.array(p['follow'])

Dex5.__init__=init
meta = json.loads((ROOT/'inputs.json').read_text())

def contacts():
    pairs,pos=json.loads(js.c2contacts())
    a=np.array(pairs,dtype=np.int32).reshape(-1,2)
    return a,np.isin(a,w.own),np.array(pos,dtype=float).reshape(-1,3)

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
    if self.plant.variant.startswith('bulb'):
        seq=f64(np.asarray(plan)+error)
        out=np.empty((len(seq),self.m.nq))
        vel=np.zeros(self.m.nv) if v is None else f64(v).copy()
        n=js.c2bulb(self.plant.variant,f64(q),vel,seq,out)
        self.steps+=4*abs(n)
        return dict(q=out,v=vel,fell=n<0)
    if self.plant.variant=='cube':
        seq=f64(np.asarray(plan)+error)
        out=np.empty((len(seq),self.m.nq))
        vel=np.zeros(self.m.nv) if v is None else f64(v).copy()
        r=json.loads(js.c2cube(f64(q),vel,seq,out,float(friction),f64(extra),f64(self.m.opt.gravity)))
        self.steps+=4*abs(r.pop('n'))
        r['s']=np.array(r['s'],dtype=np.uint8)
        return dict(q=out,v=vel,**r)
    assert extra is None
    return rollout(self,q,v,plan,last,friction,error)

LookAhead.roll=roll
Sim.play=rollout

# The pins below are executed statements in Policy.act, not timed captions.
# Insert a suspension *after* each statement, preserving its branch and result.
PROBES={
 ('bulb','closed_loop'):{126:'q[22]',161:'left',162:'near',170:'self.out',176:'k',179:'self.late',
     182:'self.press',185:'self.last',191:'f.sum()',202:'k',205:'self.u[0]',
     127:'v[0]',128:'self.U[-1][0]',129:'self.Y[-1][0]'},
 ('bulb','open_loop'):{129:'self.k'},
 ('cube','closed_loop'):{583:'q[29]',585:'now',591:'len(self.cores.jobs)',594:'len(self.cores.jobs)',
    596:'len(self.cores.jobs)',600:'self.wait',624:'len(self.cores.jobs)',625:'self.sim.steps',
    627:'int(bool(self.stop))',629:'self.t',632:'self.hold',636:'self.t',645:'len(self.cores.jobs)',646:'self.u[0]'},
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
    if name=='bulb' and policy=='closed_loop':
        # Stop inside next() only on the branch that actually executes.
        code=[line.replace('v = self.next(q)','v = yield from self.next(q)') for line in code]
        code.append('\n'*(159-len(''.join(code).splitlines())))
        for idx in range(160,207):
            line=lines[idx-1]
            if idx in probes:line+=f'; yield ({idx},float({probes[idx]}))'
            code.append(line+'\n')
        exec(compile(''.join(code),str(file),'exec'),module.__dict__,ns)
        def traced_next(self,q):
            js.c2enter(path('Policy.next'))
            return ns['Policy'].next(self,q)
        cls.next=traced_next
    cls.act=ns['Policy'].act
    # Report actual helper entries. C++ physics calls inside a simulated
    # plan are counted by the solver adapter, not by this wrapper.
    def wrap(fn):
        def logged(*args,**kw):
            js.c2enter(path(fn.__qualname__))
            return fn(*args,**kw)
        return logged
    for obj in (cls,getattr(module,'Motion',None),getattr(module,'Eyes',None),getattr(module,'Cores',None),getattr(module,'Eye',None),getattr(module,'Planner',None)):
        if obj is None or '_logged' in vars(obj):continue
        obj._logged=True
        for key in ('move','watch','look','follows','estimate','state','replay','measure','rotation',
                    'catch','pose','way','react','step','guess','J','place','see','now','sent','until','give','stuck','send','learn','level','add','run','first','solve','choose','race','decide'):
            if hasattr(obj,key):setattr(obj,key,wrap(getattr(obj,key)))
        if obj is getattr(module,'Motion',None) and hasattr(obj,'act'):obj.act=wrap(obj.act)
    if name=='pen' and policy=='open_loop':
        raw+='\n# open_plan.py\n'+(file.parent/'open_plan.py').read_text()
    if name=='balls' and policy=='open_loop':
        raw+='\n# open_motion.npy (rad)\nTABLE = '+repr(module.TABLE.tolist())
    return dict(raw=raw,lines=[[i,lines[i-1].strip()] for i in probes])

def _curve():
    with np.load(ROOT/'tasks/scenes/friction.npz') as curve:
        return dict(kinetic=curve['kinetic'].tolist(),extra=(curve['static']-curve['kinetic']).tolist(),
                    v0=float(curve['speed']))

def begin(skill,policy,world,seed):
    global w,g,p,errors,it,k,pen,cube,bulb
    pen=skill=='pen'
    cube=skill=='cube'
    bulb=skill.startswith('bulb')
    name=skill.split('_')[0]
    if cube:
        from tasks.cube import stickers
        class Book:
            def __init__(self,n):
                self.turns=np.zeros(1,dtype=int)
            def scramble(self,steps,generator=None):
                self.s=np.array([meta['cube']['scrambles'][seed]],dtype=np.uint8)
        stickers.Cube=Book
    task=find(name)
    cls=program(name,policy)
    spec=instrument(sys.modules[cls.__module__],name,policy)
    w=task.Plant(skill)
    g=task(w,None)
    errors=WORLDS[world](w,seed)
    if bulb and policy=='closed_loop':
        sys.modules[cls.__module__].free_path.cache_clear()
    p=make(cls,seed,skill)
    if cube:
        spec.update(stickers=g.cube.s[0].tolist(),book=meta['cube']['book'])
    w.d.qpos[:]=meta[skill]['starts'][policy][seed]
    g.begin()
    spec.update(q=w.q.tolist(),friction=w.m.geom_friction.tolist(),**_curve())
    if hasattr(p,'A'):
        spec.update(types=p.A.m.geom_contype.tolist(),mask=p.A.m.geom_conaffinity.tolist())
    k=0
    it=None
    return json.dumps(spec)

def cycle():
    global k
    obs=errors.see(w.q.copy(),g.cube.s[0].copy()) if cube else errors.see(w.q.copy())
    q=obs[0]
    js.c2enter(errors.see.__qualname__)
    yield 'observe',float(q[26 if bulb else 24])
    js.c2enter('Policy.act')
    u=np.asarray((yield from p.act(*(np.array(x) for x in obs))),float)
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
    if bulb:
        w.angle=js.c2release(w.q)
        yield 'release',w.angle
    if cube:
        report=json.loads(js.c2after(w.q))
        g.cube.s[0]=report['s']
        g.cube.turns[0]=report['turns']
        yield 'stickers',[report['turns'],report['flips']]
    w.touching=js.c2touch
    js.c2enter('Task.tick')
    over=g.tick(k)
    k+=1
    if bulb:j=float(g.rule.turns())
    elif cube:j=float(g.cube.turns[0])
    else:j=float(abs(g.swept)/math.tau if pen else g.rule.turns)
    done=bool(over or k>=g.ticks)
    yield 'tick',[j,bool(g.fell),False if pen or bulb or cube else bool(g.rule.stalled),None if not bulb or g.out is None else (k-1-g.out)]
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
