"""Bind the pinned arena to MuJoCo WASM and pause on executed expressions."""
import ast
import json
import math
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace, CodeType
import js
import numpy as np


def model(xml):
    m=SimpleNamespace(**json.loads(js.hl_model(xml)))
    for k in ('body_geomadr','body_geomnum','jnt_qposadr','jnt_dofadr'):
        setattr(m,k,np.asarray(getattr(m,k),dtype=np.int32))
    for k in ('body_mass','body_inertia','geom_friction','dof_damping','dof_frictionloss'):
        a=np.asarray(getattr(m,k),dtype=np.float64)
        setattr(m,k,a.reshape(-1,3) if k in ('geom_friction','body_inertia') else a)
    return m


class Data:
    def __init__(self,m):
        fields={'qpos':(m.nq,), 'qvel':(m.nv,), 'ctrl':(m.nu,),
                'site_xpos':(m.nsite,3), 'site_xmat':(m.nsite,9),
                'xpos':(m.nbody,3), 'xmat':(m.nbody,9)}
        self.buffer=np.zeros(sum(math.prod(s) for s in fields.values()))
        i=0
        for k,s in fields.items():
            j=i+math.prod(s)
            setattr(self,k,self.buffer[i:j].reshape(s))
            i=j


def mj_resetData(m,d):
    js.hl_reset(d.buffer)


def mj_setConst(m,d):
    packed=np.concatenate([m.body_mass,m.body_inertia.ravel(),m.geom_friction.ravel(),
                           m.dof_damping,m.dof_frictionloss])
    js.hl_constants(packed,d.buffer)


def mj_step(m,d):
    js.hl_solve(d.buffer)


class Renderer:
    def __init__(self,m,height=128,width=128):
        assert (height,width)==(128,128)
        self.scene=SimpleNamespace(flags=[1,1])

    def update_scene(self,d,camera):
        assert camera=='ego_rgb'

    def render(self):
        assert self.scene.flags==[0,0]
        return np.asarray(js.hl_camera().to_py(),dtype=np.uint8).reshape(128,128,3)

    def close(self):
        pass


mj=ModuleType('mujoco')
mj.MjModel=SimpleNamespace(from_xml_string=model)
mj.MjData=Data
mj.Renderer=Renderer
mj.mjtObj=SimpleNamespace(mjOBJ_SITE='site',mjOBJ_BODY='body',mjOBJ_JOINT='joint')
mj.mjtRndFlag=SimpleNamespace(mjRND_SHADOW=0,mjRND_REFLECTION=1)
mj.mj_name2id=lambda m,kind,name:getattr(m,kind)[name]
mj.mj_resetData=mj_resetData
mj.mj_setConst=mj_setConst
mj.mj_step=mj_step
sys.modules['mujoco']=mj
sys.path.insert(0,'/hl')
import arena


# Stops follow a committed assignment or the actual return from a helper.
# The payload never re-executes a conditional branch or a control command.
points={
    (14,'(r, g, b)'):('channels','[t]'),
    (15,'w'):('masks','[int(m.sum()),int(w.sum())]'),
    (27,'d'):('red','[int(d.sum())]'),
    (45,'u'):('plan','[d[0],t]'),
    (49,'n'):('reread','[n,t]'),
    (53,'q'):('speed','[v,e,f]'),
    (54,'h'):('motion','[e,f]'),
    (56,'l'):('stable','[l,t]'),
    (57,'g'):('lock','[g,x,y]'),
    (59,'(x, y, a)'):('update','[t-g,x,y]'),
    (60,'(x, y, a, g)'):('retry','[g,x,y]'),
}
for no in (18,25,32,38,44):
    points[no,'s[0]']=('infer','_initial(s[0])')

env_points={
    1015:('clip','list(act)'),
    1028:('cartesian','[*target_pos,target_yaw,finger_ctrl]'),
    1045:('slew','[self.step_count,*next_pos,next_yaw]'),
    1053:('fire','[self.step_count,*self._last_perturb_vec]'),
    1075:('ik','[sub,*q_des]'),
    1084:('physics','[self.step_count,*self.data.site_xpos[self._ee_site_id]]'),
    1092:('hit','[self.step_count,_slide(self)]'),
    1099:('grade','[self.step_count,self._success_streak,success,metric,reason,done]'),
    1118:('rgb','[self.step_count,_slide(self)]'),
}


def _initial(d):
    if d[0]==4:return [4,*d[2],*d[1],d[5]]
    k,x,y,a,X,Y,c=d
    return [k,x,y,X,Y,a]


def _slide(sim):
    if not sim._perturbation_done:return None
    actual=sim.data.xpos[sim.model.body['perturb_block']]
    x,y=sim._perturb_origin_xy
    return math.hypot(float(actual[0])-x,float(actual[1])-y)


def _watch(kind,no,lo,hi,result):
    yield kind,no,[lo,hi],[result] if kind=='yaw' else result
    return result


def point(kind,node,payload):
    args=[ast.Constant(v) for v in (kind,node.lineno,node.col_offset,node.end_col_offset)]
    return ast.copy_location(ast.YieldFrom(ast.Call(ast.Name('_watch',ast.Load()),[*args,payload],[])),node)


def after(kind,node,text,guard=None):
    expr=ast.parse(text,mode='eval').body
    ast.increment_lineno(expr,node.lineno-1)
    op=ast.copy_location(ast.Expr(point(kind,node,expr)),node)
    if guard:
        check=ast.parse(guard,mode='eval').body
        ast.increment_lineno(check,node.lineno-1)
        op=ast.copy_location(ast.If(check,[op],[]),node)
    return op


class Stops(ast.NodeTransformer):
    def __init__(self,physics=False):
        self.physics=physics
        self.found=set()

    def visit_Call(self,node):
        self.generic_visit(node)
        if self.physics or node.lineno<12 or not isinstance(node.func,ast.Name):return node
        kind={'P':'position','C':'center','G':'position','Q':'yaw'}.get(node.func.id)
        return point(kind,node,node) if kind else node

    def visit_Return(self,node):
        self.generic_visit(node)
        if self.physics or node.lineno<12:return node
        steps=[]
        if node.lineno==73:
            # Only the selected tuple is annotated. The loop and u<m test
            # have already run when this branch yields.
            steps.append(after('phase',node,"[k,u,m,i,z,j,p]"))
        node.value=point('track' if node.lineno==63 else 'command',node,node.value)
        return steps+[node]

    def stmt(self,node):
        self.generic_visit(node)
        if self.physics:
            key=node.lineno
            if key not in env_points:return node
            kind,text=env_points[key]
            guard={1075:'sub==1',1084:'sub==N_SUBSTEPS'}.get(key)
        else:
            if not isinstance(node,ast.Assign):return node
            key=node.lineno,ast.unparse(node.targets[0])
            if key not in points:return node
            kind,text=points[key]
            guard=None
        self.found.add(key)
        return [node,after(kind,node,text,guard)]

    visit_Assign=stmt
    visit_AugAssign=stmt
    visit_Expr=stmt


text=Path('/hl/policy.py').read_text()
source=ast.parse(text,'policy.py')
table=next(n.iter.value for n in ast.walk(source) if isinstance(n,ast.For) and n.lineno==66)
bounds={(k,row.elts[0].value):(row.lineno,[row.col_offset,row.end_col_offset])
        for k,chain in enumerate(table.elts) for row in chain.elts}
edits=Stops()
code=compile(ast.fix_missing_locations(edits.visit(source)),'policy.py','exec')
assert edits.found==set(points),set(points)-edits.found
original=compile(text,'policy.py','exec')

source=ast.parse(Path('/hl/arena.py').read_text(),'arena.py')
step=next(n for n in ast.walk(source) if isinstance(n,ast.FunctionDef) and n.name=='step')
edits=Stops(True)
tree=edits.visit(ast.Module([step],[]))
assert edits.found==set(env_points),set(env_points)-edits.found
sandbox={**vars(arena),'_watch':_watch,'_slide':_slide}
exec(compile(ast.fix_missing_locations(tree),'arena.py','exec'),sandbox)
arena.Arena.step=sandbox['step']
arena.Arena.step.__qualname__='Arena.step'

monitor=sys.monitoring
tool=monitor.PROFILER_ID
monitor.use_tool_id(tool,'RGB action trace')
events=monitor.events
names={}
paths=[]
lines=[]
native={id(f):n for n,f in [('np.where',np.where),('np.angle',np.angle),('np.clip',np.clip),
    ('math.hypot',math.hypot),('math.atan2',math.atan2),('math.sin',math.sin),('math.cos',math.cos)]}
def report(frame,end=None):
    names_=[end] if end else []
    while frame is not None:
        if frame.f_code in names:
            names_.append(names[frame.f_code])
        elif frame.f_code.co_name not in ('<genexpr>','<listcomp>','<setcomp>','<dictcomp>'):
            break
        frame=frame.f_back
    if names_:paths.append(' › '.join(reversed(names_)))


def start(code,offset):
    report(sys._getframe(1))


def line(code,no):
    if no>0:lines.append(no)


def op(code,offset,fn,a):
    if name:=native.get(id(fn)):
        report(sys._getframe(1),name)


def watch(code,name,policy=False,calls=False):
    names[code]=name
    mask=events.PY_START
    if policy:mask|=events.LINE
    if calls:mask|=events.CALL
    monitor.set_local_events(tool,code,mask)


monitor.register_callback(tool,events.PY_START,start)
monitor.register_callback(tool,events.LINE,line)
monitor.register_callback(tool,events.CALL,op)
for c in code.co_consts:
    if isinstance(c,CodeType):watch(c,c.co_name,True,True)
for fn in (arena.Arena.step,arena.Arena._evaluate_task,arena.Arena._trigger_task3_perturbation,
           arena._solve_arm_ik,arena.Arena._render_ego_rgb,mj_step,Renderer.render):
    watch(fn.__code__,fn.__qualname__,False,fn is arena.Arena.step)


def serial(v):
    if isinstance(v,np.generic):return v.item()
    raise TypeError(type(v).__name__)


current=None
env=None


def reset(task,perturb,seed,validate=False):
    global env,current,obs,finished,action,proof,state,shadow
    if current is not None:current.close()
    current=None
    args=int(task),bool(perturb),int(seed)
    if env is None or (env.task_id,env.perturbed)!=args[:2]:
        arena._BASE_MODEL_CACHE.clear()
        arena._RENDERER_CACHE.clear()
        env=arena.Arena(args[0],args[2],args[1])
    obs=env.reset(seed=args[2])
    # Match benchmark._instantiate_episode_callable with a fresh namespace.
    ns={'__name__':'__policy_episode__','_watch':_watch,'_initial':_initial}
    exec(code,ns)
    action=ns['act']
    state={}
    proof=None
    if validate:
        ns={'__name__':'__policy_episode__'}
        exec(original,ns)
        shadow={}
        proof=ns['act']
    finished=False
    paths.clear()
    lines.clear()


def cycle():
    global finished,obs
    view=np.array(obs,dtype=np.uint8,copy=True)
    view.setflags(write=False)
    t=env.step_count
    out=yield from action(view,t,state)
    cmd=np.asarray(out,dtype=np.float64).reshape(-1)
    if cmd.size!=5 or not np.all(np.isfinite(cmd)):raise ValueError('Non-finite or invalid command')
    if proof is not None:
        raw=proof(view,t,shadow)
        if not np.array_equal(raw,cmd) or shadow!=state:
            raise ValueError('Trace changed a command or state at t='+str(t))
    obs,finished,_=yield from env.step(cmd)


def advance():
    global current
    if current is None:
        if finished:return 'true'
        current=cycle()
    try:
        kind,no,span,p=next(current)
        if kind=='phase':no,span=bounds[p[0],p[2]]
        packet=json.dumps([kind,no,span,p,lines,paths],default=serial,allow_nan=False,separators=(',',':'))
    except StopIteration:
        current=None
        packet='true' if finished else 'false'
    lines.clear()
    paths.clear()
    return packet
