"""Selected upstream Python blocks, isolated from native I/O.

Only digest-checked sources are made available by source.js. No module startup,
device driver, rendering backend or network entry point is evaluated.
"""
import ast
import json
import os
import sys
from types import SimpleNamespace as NS, ModuleType
from pathlib import Path
from dataclasses import dataclass
import numpy as np

# Each probe is attached to the corresponding source statement. A stack of
# actual calls is collected while that statement runs, including nested calls.
# Nothing here advances based on browser wall time.
P='plant.py'
S='pilot_seat.py'
A='assess.py'
F='friction_world.py'
probes={
    P:{
        220:(1,'[ref[watch],vel[watch],d.qpos[self.qadr[watch]]]'),
        221:(2,'[target[watch]]'),223:(3,'[err[watch]]'),
        226:(4,'[int(frozen.sum()),force[watch]]'),228:(5,'[self.offset[watch]]'),
        231:(6,'[d.ctrl[self.act].tolist()]')},
    S:{
        64:(8,'[uncertainty*1000]'),73:(9,'[nominal*1000]'),79:(10,'[budget*1000]'),
        93:(11,'[intervals]'),674:(12,'[(heights*1000).tolist()]'),
        716:(15,'[float(np.linalg.norm(measured.dp))*1e6]'),
        721:(16,'[float(np.linalg.norm(self.free.dp))*1e6]'),
        767:(17,'[fit["depth_mm"],fit["margin_mm"]]'),
        771:(18,'[soft_contact,reaction["axial_N"]]'),
        772:(19,'[ok,depth,fit["margin_mm"]]')},
    A:{
        42:(20,'[stage,float(rise.max()*1000),bool(ok.any())]'),
        171:(24,'[edge_clearance_m*1000]'),172:(25,'[tilt_deg]'),
        180:(26,'[desk_ok,on_desk,released,z_local_m*1000]'),
        199:(27,'[full,first,lifted,rot,relift,desk_ok]')},
    F:{1048:(21,'[rest,moved["mm"],moved["deg"]]')}
}
events=[]
stack=[]
groups=[]
# Left shoulder pitch in the published drive index order.
watch=6

def _invoke(label, fn, /, *args, **kwargs):
    stack.append(label)
    for rec in groups:
        key=' → '.join(stack[rec[3]:])
        rec[2][key]=rec[2].get(key,0)+1
    try:
        return fn(*args,**kwargs)
    finally:
        stack.pop()

def _start(n,owner):
    groups.append((n,owner,{},len(stack)))

def _stop(values):
    n,owner,calls,_=groups.pop()
    events.append([n,owner,list(calls.items()),values])

def _test(n,owner,cond,*context):
    events.append([n,owner,[],[bool(cond),*context]])
    return cond

class Probe(ast.NodeTransformer):
    def __init__(self,path,owner):
        self.path,self.owner=path,owner
    def visit_FunctionDef(self,node):
        prev=self.owner
        self.owner=node.name if not prev else prev+'.'+node.name
        out=self.generic_visit(node)
        self.owner=prev
        return out
    def visit_Assign(self,node):
        instr=probes.get(self.path,{}).get(node.lineno)
        self.generic_visit(node)
        if not instr:return node
        n,vals=instr
        return [ast.parse(f'_start({n},{self.owner!r})').body[0],node,
                ast.parse(f'_stop({vals})').body[0]]
    visit_AugAssign=visit_Assign
    def visit_If(self,node):
        terms={(S,689):(13,'tr["reaction"]["axial_N"]'),
               (S,691):(14,'tr["depth_mm"],tr["margin_mm"]'),
               (F,1067):(22,'mt["z_mm"],lo,hi')}
        inst=terms.get((self.path,node.lineno))
        self.generic_visit(node)
        if inst:
            n,values=inst
            node.test=ast.Call(ast.Name('_test',ast.Load()),
                               [ast.Constant(n),ast.Constant(self.owner),node.test,
                                *ast.parse('['+values+']',mode='eval').body.elts],[])
        return node
    def visit_Call(self,node):
        name=ast.unparse(node.func)
        self.generic_visit(node)
        if not isinstance(node.func,(ast.Name,ast.Attribute)):
            return node
        if name in ('len','int','bool','float','round','range','dict','set','zip'):return node
        label={'self.reference':'DriveServo.reference','support.levels':'Support.levels',
               'support.release_room':'Support.release_room','g.fit':'Guide.fit',
               'self.datum':'Guide.datum','self.offset':'Guide.offset',
               'self.release_room':'Support.release_room'}.get(name,name)
        node.args=[ast.Constant(label),node.func,*node.args]
        node.func=ast.Name('_invoke',ast.Load())
        return node

def load(path,functions=(),classes=None,constants=(),slices=None):
    tree=ast.parse(Path(path).read_text(),filename=path)
    program=[]
    for node in tree.body:
        if isinstance(node,ast.FunctionDef) and node.name in functions:
            program.append(Probe(path,'').visit(node))
        if isinstance(node,ast.Assign) and ast.unparse(node.targets[0]) in constants:
            program.append(node)
        if isinstance(node,ast.ClassDef) and node.name in (classes or {}):
            node.body=[fn for fn in node.body if isinstance(fn,ast.FunctionDef)
                       and fn.name in classes[node.name]]
            node.decorator_list=[]
            program.append(Probe(path,node.name).visit(node))
    mod=ast.fix_missing_locations(ast.Module(program,[]))
    exec(compile(mod,path,'exec'),globals())

def block(path,owner,lines):
    # These slices begin at recorded observations. Keep original expression
    # order, conditions and source coordinates, excluding device I/O.
    tree=ast.parse(Path(path).read_text(),filename=path)
    nodes={x.lineno:x for x in ast.walk(tree) if isinstance(x,ast.stmt)}
    body=[]
    for i in lines:
        stm=nodes[i]
        if path==S and i in (689,691):
            # A rejected move diverges from the recorded branch; there is no
            # captured shoulder-retry trajectory to consume in that case.
            stm.body=ast.parse('raise ValueError("Entry guard rejected this checkpoint")').body
        if path==F and i==1100:
            stm=ast.Assign([ast.Name('result',ast.Store())],stm.value.elts[0],lineno=i,col_offset=0,end_lineno=i,end_col_offset=22)
        body.append(stm)
    mod=ast.Module(body,[])
    return compile(ast.fix_missing_locations(Probe(path,owner).visit(mod)),path,'exec')

def initialize(payload):
    global z,driver,d,guide,support,pilot,cv,feed,commands,proof,rotary,desk,lifts,frame,arm,moves
    z=json.loads(payload)
    feed=z['feeds'][0]
    os.environ['COAP_CENTER_SOFT_DROP']=feed['env']
    cv=ModuleType('cv_seat')
    cv.RELEASED_H_MM,cv.PRE_M,cv.ROTARY_HOLD_M,cv.TRACK_STOP_MM=map(feed.get,['released','pre','hold','track'])
    sys.modules['cv_seat']=cv
    load('pilot_profile.py',functions=['radius_at'])
    sys.modules['pilot_profile']=NS(radius_at=radius_at)
    load('center_seat.py',classes={'Support':['release_room','levels']},constants=['CORRECTION_ROOM','TRIM_ROOM'])
    load('pilot_geometry.py',classes={'Guide':['datum','offset','fit']})
    load('pilot_feedback.py',classes={'Residual':['measure']})
    load(S,functions=['depth_required','feed_heights','_soft_shoulder_contact'])
    load(P,classes={'DriveServo':['reference','apply']})
    load(A,functions=['held_lift','first_lift_stage'],constants=['HELD_RISE'])
    # Residual's two array fields are the only required dataclass constructor.
    Residual.__annotations__={'dr':np.ndarray,'dp':np.ndarray}
    dataclass(frozen=True)(Residual)
    guide=Guide();guide.__dict__.update(feed['g'])
    support=Support();support.__dict__.update(feed['support'])
    driver=DriveServo()
    for name in ['ff','act','qadr','range','flim']:
        setattr(driver,name,np.asarray(z[name]))
    driver._native_drive=None
    driver.period=z['period']
    driver.m=NS(opt=NS(timestep=0))
    driver.integrator=z['integrator']
    d=NS(ctrl=np.zeros(24),actuator_force=np.zeros(24))
    arm=NS(support=support,vision_noise=feed['vision_noise_m'])
    moves=z['moves']
    pilot=block(S,'PilotSeat.advance',[674])
    commands=block(S,'PilotSeat.advance',[689,691])
    frame=block(S,'PilotSeat.advance',[716,717,718,719,720,721])
    proof=block(S,'PilotSeat.prove',[767,768,769,770,771,772])
    rotary=block(F,'physical_check_iw005',[1048,1050,1051,1053,1054,1100])
    lifts=block(A,'assess',[144,146])
    desk=block(A,'assess',[165,166,167,168,169,170,171,172,173,175,176,180,199])

def plain(o):
    return o.tolist() if hasattr(o,'tolist') else str(o)

def pack():
    assert not groups and not stack
    return json.dumps(events,default=plain,allow_nan=False,separators=(',',':'))

def drive(row):
    events.clear()
    x=np.array(json.loads(row))
    d.time,driver.m.opt.timestep=x[:2]
    driver.start,driver.goal,driver.t0,driver.offset,d.actuator_force[driver.act]=x[3:103].reshape(5,-1)
    d.qpos=x[103:]
    driver.apply(d)
    return pack()

def task(which):
    global heights
    events.clear()
    if which=='feed':
        arm.free=NS(dp=np.asarray(moves[0]['dp']))
        ctx=dict(self=arm,g=guide,attempt=feed['attempt'])
        exec(pilot,globals(),ctx)
        heights=ctx['heights']
        assert len(heights)==len(moves)
    elif which.startswith('move'):
        k=int(which[-1]);m=moves[k]
        s=NS(H=np.asarray(m['H']),Fe=np.asarray(m['Fe']))
        ctx=dict(self=arm,s=s,g=guide,tr=m['tr'],actual=np.asarray(m['actual']))
        exec(commands,globals(),ctx)
        if k+1<len(moves):
            ctx.update(cmd=np.asarray(m['cmd']))
            exec(frame,globals(),ctx)
            assert np.allclose(arm.free.dp,moves[k+1]['dp'],rtol=0,atol=1e-12)
        else:
            v=z['proof_input']
            ctx.update(T=np.asarray(v['T']),reaction=v['reaction'])
            exec(proof,globals(),ctx)
    elif which=='score':
        v=z['seat_input']
        ctx=dict(v,name='rotary',world=NS(p={'metal_pen_tol_mm':v['metal_limit']}))
        exec(rotary,globals(),ctx)
        events.append([23,'physical_check_iw005',[],[ctx['result'],ctx['why']]])
        a=NS(**z['audit'])
        v=z['score_input']
        table=np.array(v['table'])
        env=dict(globals(),a=a,up=table[:3,2],pos=np.array(a.pos),stages=np.asarray(a.stage),
                 part=[np.array(a.final)],entered=v['entered'],rot=ctx['result'],on_desk=v['footprint'],
                 PART=NS(radius=v['radius'],desk_rest=v['desk_rest']),ROTARY_RADIUS=v['rotary_radius'],
                 WORLD=v['world'],plant=NS(table=table,fixture={'rotary':np.array(v['fixture'])}))
        exec(lifts,env)
        exec(desk,env)
    else:
        raise ValueError('Unknown checkpoint')
    return pack()
