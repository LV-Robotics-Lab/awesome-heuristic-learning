"""Use the pinned arena in CPython. All physical state belongs to MuJoCo WASM."""
import ast
import json
import sys
from functools import lru_cache
from pathlib import Path
from types import CodeType, ModuleType, SimpleNamespace as Obj

import js
import numpy as np


def view(buf):
    return np.asarray(buf.to_py(), dtype=np.float64)


# Attribute subset used by the original arena. Mutable model fields retain
# the exact shape and dtype of the native binding during in-place updates.
class Model:
    def __init__(self, info):
        self.nv = info['nv']
        self.nbody = info['nbody']
        self.map = info['index']
        self.opt = Obj(timestep=info['dt'])
        self.vis = Obj(headlight=Obj(**{k:np.array(v,dtype='f4') for k,v in info['head'].items()}))
        for key,(cols,kind,values) in info['arrays'].items():
            a = np.array(values,dtype=kind)
            setattr(self,key,a.reshape(-1,cols) if cols else a)

    def body(self, name):
        return Obj(id=self.map['body'][name])

    def geom(self, name):
        return Obj(id=self.map['geom'][name])

    def actuator(self, name):
        return Obj(id=self.map['actuator'][name])

    def site(self, name):
        return Obj(id=self.map['site'][name])

    def light(self, name):
        return Obj(id=self.map['light'][name])

    def camera(self, name):
        return Obj(id=self.map['camera'][name])

    def joint(self, name):
        i = self.map['joint'][name]
        return Obj(id=i,qposadr=self.jnt_qposadr[i:i+1],dofadr=self.jnt_dofadr[i:i+1],
                   range=self.jnt_range[i])


class Data:
    def __init__(self,m):
        self.model = m
        self.qpos = m.qpos0.copy()
        self.ctrl = np.zeros(len(m.map['actuator']))
        self.qvel = np.zeros(m.nv)
        self.xpos = np.zeros((m.nbody,3))
        self.xmat = np.zeros((m.nbody,9))
        self.site_xpos = np.zeros((len(m.map['site']),3))
        self.site_xmat = np.zeros((len(m.map['site']),9))
        self.time = 0
        self.ncon = 0
        self.warning = Obj(number=np.zeros(1))
        self.contact = Obj()

    def body(self, name):
        i = self.model.map['body'][name]
        return Obj(id=i,xpos=self.xpos[i],xmat=self.xmat[i])

    def sync(self, raw):
        p = view(raw)
        self.time = float(p[0])
        self.warning.number[0] = p[1]
        j = 2
        for a in (self.qpos,self.qvel,self.xpos,self.xmat,self.site_xpos,self.site_xmat):
            a.flat[:] = p[j:j+a.size]
            j += a.size
        contacts = p[j:].reshape(-1,3)
        self.ncon = len(contacts)
        self.contact.geom = contacts[:,:2].astype(np.int32)
        self.contact.dist = contacts[:,2]


def mj_setConst(m,d):
    js.c49_constants(m.geom_rgba,m.geom_friction,m.body_mass,m.body_inertia,m.light_pos,
                     m.light_diffuse,m.cam_pos,m.cam_quat,m.dof_frictionloss,
                     m.vis.headlight.ambient,m.vis.headlight.diffuse)


def mj_resetData(m,d):
    js.c49_reset()
    d.qpos[:] = m.qpos0
    d.qvel[:] = 0
    d.ctrl[:] = 0


def mj_forward(m,d):
    d.sync(js.c49_forward(d.qpos,d.ctrl))


def mj_step(m,d,nstep):
    # The tapped point is directly after the arena's whole 20 x 1 ms loop.
    # Include external changes in velocity made by LetterPushes.step.
    d.sync(js.c49_step(nstep,d.qvel,d.ctrl))


def mj_kinematics(m,d):
    p = view(js.c49_kin(*d.qpos))
    n = d.site_xpos.size
    d.site_xpos.flat[:] = p[:n]
    d.site_xmat.flat[:] = p[n:]


def mj_comPos(m,d):
    js.c49_com()


def mj_jacSite(m,d,pos,rot,site):
    jac = view(js.c49_jac(site)).reshape(6,m.nv)
    pos[:] = jac[:3]
    rot[:] = jac[3:]


def mju_mat2Quat(q,mat):
    q[:] = view(js.c49_quat(*mat))


def mju_quat2Vel(v,q,dt):
    v[:] = view(js.c49_vel(dt,*q))


def mju_axisAngle2Quat(q,axis,angle):
    q[:] = view(js.c49_axis(angle,*axis))


def mju_quat2Mat(mat,q):
    mat[:] = view(js.c49_mat(*q))


def mju_mulQuat(q,a,b):
    q[:] = view(js.c49_mul(*a,*b))


class Renderer:
    def __init__(self,m,h,w):
        assert (h,w)==(480,640)

    def update_scene(self,d,camera):
        self.camera = camera

    def render(self):
        raw = js.c49_camera(self.camera).to_py()
        return np.frombuffer(raw,dtype='u1').reshape(480,640,3)


mj = ModuleType('mujoco')
mj.MjModel,mj.MjData,mj.Renderer = Model,Data,Renderer
mj.mjtGeom = Obj(mjGEOM_BOX=6,mjGEOM_CYLINDER=5,mjGEOM_PLANE=0)
mj.mjtJoint = Obj(mjJNT_HINGE=3)
for key,fn in list(globals().items()):
    if key.startswith(('mj_', 'mju_')):
        setattr(mj,key,fn)
sys.modules['mujoco'] = mj


# Mark actual Python entries, returns and suspension points. Helpers outside
# the original program are excluded from the call tree.
mon = sys.monitoring
ev = mon.events
tool = mon.PROFILER_ID
mon.use_tool_id(tool,'Camera-only arms')
labels = {}
visits = []
active = False
watching = False


def path(frame,tail=()):
    names = list(tail)
    while frame:
        name = labels.get(frame.f_code)
        if name:
            if name=='set_goal':
                name = 'Handle.'+frame.f_locals['arm']
            names.append(name)
            if name=='play':
                break
        frame = frame.f_back
    if names:
        js.c49_enter(' › '.join(reversed(names)))


def entered(c,offset):
    if active:
        path(sys._getframe(1))


def visit(c,line):
    if active and (not visits or visits[-1]!=line):
        visits.append(line)


_numpy_calls={id(fn):name for fn,name in (
    (np.linalg.solve,'np.linalg.solve'), (np.where,'np.where'),
    (np.indices,'np.indices'), (np.rollaxis,'np.rollaxis'))}


def call(c,offset,fn,arg):
    if active:
        name=_numpy_calls.get(id(fn))
        if name:
            path(sys._getframe(1),(name,))


def returned(c,offset,value):
    if not watching:
        return
    name = labels[c]
    if name=='Handle.see':
        js.c49_seen(value)
    if name=='World.kick':
        loc = sys._getframe(1).f_locals
        js.c49_push(loc['name'],*loc['linear'],loc['spin'])


def watch(c,name,mask):
    labels[c] = name
    mon.set_local_events(tool,c,mask)


def follow(root):
    for c in root.co_consts:
        if isinstance(c,CodeType):
            name = c.co_name
            if name.startswith('<'):
                name = name[1:-1]+'@'+str(c.co_firstlineno)
            watch(c,name,ev.PY_START | ev.PY_RESUME | ev.LINE | ev.CALL)
            follow(c)


for event,handler in ((ev.PY_START,entered),(ev.PY_RESUME,entered),
                      (ev.PY_RETURN,returned),(ev.LINE,visit),(ev.CALL,call)):
    mon.register_callback(tool,event,handler)


def pause(label):
    return ast.Expr(ast.Yield(ast.Constant(label)))


def delegate(node):
    return ast.copy_location(ast.YieldFrom(node),node)


def observe(node,kind):
    # Return the actual call result unchanged, including NumPy arrays.
    hook = ast.Call(ast.Name('_breakpoint',ast.Load()),[ast.Constant(kind),node],[])
    return ast.copy_location(ast.YieldFrom(hook),node)


def breakpoint_(kind,value):
    yield kind,value
    return value


class PolicyStops(ast.NodeTransformer):
    """Only add pause points. The short program reuses H, C, O and X."""
    def visit_Call(self,node):
        self.generic_visit(node)
        n,f = node.lineno,node.func
        if isinstance(f,ast.Name):
            name = f.id
            if name in ('R','G','I','T') or (name=='H' and n==32) or (
                name=='C' and n<=32) or (name=='O' and n==72) or (name=='X' and 62<=n<=65):
                return delegate(node)
            if name=='B':
                return observe(node,'axis')
        if isinstance(f,ast.Attribute):
            if f.attr in ('see','width','solve'):
                return observe(node,f.attr)
        if n==14 and isinstance(f,ast.Subscript):
            return observe(node,'goal')
        return node

    def visit_Return(self,node):
        self.generic_visit(node)
        if node.lineno==9:
            node.value=observe(node.value,'masks')
        return node


    def visit_If(self,node):
        self.generic_visit(node)
        if node.lineno in (19,33,66):
            node.test=observe(node.test,{19:'blue',33:'four',66:'green'}[node.lineno])
        return node


class ArenaStops(ast.NodeTransformer):
    """Add a parallel stepping entry point. Keep the original for direct checks."""
    def visit_For(self,node):
        if node.lineno!=181:
            return self.generic_visit(node)
        assert len(node.body)==1 and ast.unparse(node.iter)=='range(self.steps_per_tick)'
        step = node.body[0]
        assert ast.unparse(step)=='mujoco.mj_step(self.model, self.data)'
        # Use one foreign function call for the same 20 WASM steps.
        step.value.args.append(node.iter.args[0])
        return step

    def visit_FunctionDef(self,node):
        self.generic_visit(node)
        if node.name=='tick':
            tick = ast.FunctionDef(name='tick_live',args=node.args,body=list(node.body),
                                   decorator_list=[],type_params=[])
            # Same ordered judge clauses after the newly inserted pause.
            tick.body.insert(1,ast.copy_location(pause('physics'),node.body[0]))
            return [node,ast.copy_location(tick,node)]
        if node.name=='advance':
            loop = node.body[-1]
            assert isinstance(loop,ast.For) and ast.unparse(loop.body[0])=='self.tick()'
            step = ast.Expr(delegate(ast.Call(ast.Attribute(ast.Name('self',ast.Load()),'tick_live',ast.Load()),[],[])))
            live = ast.FunctionDef(name='advance_live',args=node.args,decorator_list=[],type_params=[],
                                   body=[*node.body[:-1],ast.copy_location(pause('run'),node.body[-2])])
            live.body.append(ast.copy_location(ast.For(target=loop.target,iter=loop.iter,
                body=[ast.copy_location(item,loop.body[0]) for item in (pause('control'),step,pause('judge'))]
                     +loop.body[1:],orelse=[]),loop))
            return [node,ast.copy_location(live,node)]
        return node


def load_arena():
    # scene.build_model has already compiled the MjSpec. Bind that checked,
    # pristine workcell. Stage.randomize and all task initializers still run.
    global arena,robot
    sys.path.insert(0,'/')
    from arena import scene,robot
    scene.build_model = current_model
    from arena import tasks
    arena = ModuleType('arena.episode')
    arena.__package__='arena'
    arena.__file__='/arena/episode.py'
    sys.modules[arena.__name__]=arena
    tree=ast.parse(Path(arena.__file__).read_bytes(),arena.__file__)
    exec(compile(ast.fix_missing_locations(ArenaStops().visit(tree)),arena.__file__,'exec'),vars(arena))
    # The synchronous run(t) handle returns None. This copy of make_handle
    # delegates only its run method to the pausable advance loop.
    tree=ast.parse(Path('/arena/robot.py').read_bytes(),'/arena/robot.py')
    func=next(node for node in tree.body if isinstance(node,ast.FunctionDef) and node.name=='make_handle')
    func.name='make_handle_live'
    call,=[node for node in ast.walk(func) if isinstance(node,ast.Expr) and node.lineno==220]
    assert ast.unparse(call)=='advance(float(t))'
    call.value=delegate(call.value)
    exec(compile(ast.fix_missing_locations(ast.Module([func],[])),'/arena/robot.py','exec'),vars(robot))
    for method in (arena.Episode.advance_live,arena.Episode.tick_live,arena.Episode.contacts,
                   arena.Stage.render,robot.Controller.duration_for,robot.Controller.waypoints,
                   robot.Controller.solve,robot.Controller.write_controls,robot.Controller.measured_width,
                   tasks.LetterPushes.step,tasks.World.kick,tasks.letters_done,tasks.markers_done,
                   tasks.cube_done,tasks.earbuds_done,mj_step,Renderer.render):
        name=method.__qualname__.removesuffix('_live')
        watch(method.__code__,name,ev.PY_START|ev.PY_RESUME|
              (ev.PY_RETURN if method==tasks.World.kick else 0)|
              (ev.CALL if method==robot.Controller.solve else 0))


def current_model(scene):
    assert scene==config['scene']
    return model


def prepare(info):
    global model,config,play,original
    config=json.loads(info)
    model=Model(config)
    load_arena()
    source=Path('/policy.py').read_bytes()
    assert len(source)==4999
    direct={}
    exec(compile(source,'/policy.py','exec'),direct)
    original=direct['play']
    # The uninstrumented compilation above runs in the independent check.
    tree=PolicyStops().visit(ast.parse(source,'/policy.py'))
    code=compile(ast.fix_missing_locations(tree),'/policy.py','exec')
    follow(code)
    env={'_breakpoint':breakpoint_}
    exec(code,env)
    play=env['play']


def direct_handle(h):
    for fn,name in ((h.L,'set_goal'),(h.run,'Handle.run'),(h.see,'Handle.see'),(h.width,'Handle.width')):
        watch(fn.__code__,name,ev.PY_START|ev.PY_RESUME|ev.PY_RETURN)


def trial():
    try:
        yield from play(e.handle)
    except robot.EpisodeOver:
        pass
    except (IndexError,ValueError,FloatingPointError,UnboundLocalError) as error:
        e.outcome=e.outcome or (False,f'policy error: {type(error).__name__}: {error}')
    # The released play() finishes by repeatedly calling R(.3).
    if e.outcome is None:
        raise RuntimeError('Unexpected controller return')
    success,reason=e.outcome
    return arena.Result(e.task.name,e.split,e.seed,success,reason,e.clock())


def reset(task,seed,direct=False):
    global e,stream,active,watching
    if 'stream' in globals() and stream is not None:
        stream.close()
    active=watching=False
    e=arena.Episode(task,'test',seed)
    assert e.steps_per_tick==20
    if not direct:
        e.handle=robot.make_handle_live(e.controller,e.advance_live,e.stage.render,e.clock)
    direct_handle(e.handle)
    visits.clear()
    stream=None if direct else trial()
    active=not direct
    watching=True
    return json.dumps(dict(pushes=len(e.pushes.pushes) if e.pushes else 0,
                           initial=e.data.qpos.tolist(),time=e.clock()))


@lru_cache(maxsize=32)
def positions(code):
    # The instruction pointer indexes two-byte code units, including caches.
    return tuple(code.co_positions())


def source_position():
    p=stream
    at=origin=duration=None
    while hasattr(p,'gi_frame') and p.gi_frame is not None:
        f=p.gi_frame
        if f.f_code.co_filename=='/policy.py':
            n=f.f_lineno
            if f.f_code.co_name=='play':
                origin=n
            at=dict(line=n)
            row,_,a,b=positions(f.f_code)[f.f_lasti//2]
            if row==n and a is not None and b is not None and b>a:
                at['span']=[a,b]
        if f.f_code.co_name=='advance_live' and p.gi_yieldfrom is None:
            duration=float(f.f_locals['duration'])
        p=p.gi_yieldfrom
    return at,origin,duration


def resume():
    visits.clear()
    try:
        item=next(stream)
    except StopIteration as end:
        return json.dumps(dict(op='result',result=end.value.as_dict(),lines=visits),allow_nan=False)
    op,value = item if isinstance(item,tuple) else (item,None)
    at,origin,duration=source_position()
    if op=='masks':
        value=[int(x.sum()) for x in value]
    elif op=='see':
        value=None
    elif op=='solve':
        value=value.tolist()
    elif op=='axis':
        (x,y)=value
        value=[x.real,x.imag,y.real,y.imag]
        value=[float(a) if np.isfinite(a) else None for a in value]
    elif op=='goal':
        f=stream.gi_yieldfrom
        while hasattr(f,'gi_yieldfrom') and f.gi_code.co_name!='G':
            f=f.gi_yieldfrom
        s=f.gi_frame.f_locals['s']
        arm='_LR'[s]
        g=e.controller.goal[arm]
        value=[arm,*g.position.tolist(),g.width]
    elif op=='run':
        value=duration
    elif op in ('blue','four','green'):
        value=bool(value)
    elif op=='control':
        js.c49_control(e.data.ctrl)
    elif op=='judge':
        value=[e.held,e.outcome is not None]
        if e.pushes is not None:
            js.c49_velocities(e.data.qvel)
    if op=='width':
        arm='_LR'[stream.gi_yieldfrom.gi_frame.f_locals['s']]
        value=[arm,float(value)]
    return json.dumps(dict(op=op,value=value,at=at,origin=origin,lines=visits),
                      separators=(',',':'),allow_nan=False)
