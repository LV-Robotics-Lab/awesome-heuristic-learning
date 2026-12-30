"""GraspByCode adapter. See LICENSE. Policy globals have no scene object or scoring mask."""
import ast
import json
import sys
import types
from pathlib import Path
import js
import numpy as np

SOURCE='/nero_policy.py'
raw=Path(SOURCE).read_text()
Namespace=types.SimpleNamespace


def arr(view):
    return np.asarray(view.to_py(),dtype=float)


# Only the nine-joint, object-free calibration model crosses this bridge.
class Model:
    nv=9
    def __init__(self, info):
        self.ids={'bin':info['box'],'gripper_base':info['gripper']}
        self.initial=np.array(info['initial'],dtype=float)
        self.jnt_range=np.array(info['range']).reshape(-1,2)
        self.geom_margin=np.array(info['margin'],dtype=float)
        self.geom_bodyid=np.array(info['bodies'])
    def body(self,key):
        return Namespace(id=self.ids[key])


class Data:
    def __init__(self,model):
        self.qpos=model.initial.copy()
        self.xpos=np.zeros((model.geom_bodyid.max()+1,3))
        self.xmat=np.zeros((len(self.xpos),9))


def forward(m,d):
    i=m.ids['gripper_base']
    link=arr(js.nero_fk(*d.qpos))
    d.xpos[i]=link[:3]
    d.xmat[i]=link[3:]


def jac(m,d,jp,jr,point,bid):
    jp[:],jr[:]=arr(js.nero_jac(bid,*point)).reshape(2,3,9)


def position(m,d):
    d.ncon=js.nero_contacts(*d.qpos)


mj=types.ModuleType('mujoco')
mj.MjData=Data
mj.mj_kinematics=forward
mj.mj_comPos=lambda m,d:js.nero_com()
mj.mj_jac=jac
mj.mj_fwdPosition=position
sys.modules['mujoco']=mj


def owner():
    parts=[]
    f=sys._getframe(2)
    while f:
        if f.f_code.co_filename==SOURCE:
            parts.append(f.f_code.co_qualname)
        f=f.f_back
    return ' › '.join(reversed(parts))


def enter():
    js.nero_enter(owner())


def where():
    f=sys._getframe(2)
    while f:
        if f.f_code.co_filename==SOURCE:
            return f.f_lineno
        f=f.f_back
    return 0


# Each yield suspends a real call. Its result is returned to the original
# expression once, preserving the policy's own tests and short-circuits.
def observed(loc,key,fn,*args,**kwargs):
    if key in ('phase','report','finish_attempt'):
        js.nero_enter(owner()+' › Port.'+key)
    result=fn(*args,**kwargs)
    if key=='patches':
        js.nero_groups(result.astype('uint16').ravel())
        value=int(np.count_nonzero(np.unique(result)))
    elif key=='pose':
        value=[result is not None,round(1000*args[0][0],1),round(1000*args[0][1],1)]
    elif key in ('protected','delivery','sweep','safe','clear_fingers'):
        value=bool(result) if key in ('safe','clear_fingers') else result is not None
    elif key=='phase':
        value=args[0]
    elif key=='start_attempt':
        value=[args[1]['rule'],round(1000*args[1]['opening'],1)]
    elif key=='report':
        value={k: v if isinstance(v,str) else float(v) for k,v in kwargs.items()}
    else:
        value=''
    yield [key,value,loc]
    return result


def tick(port,loc,ctrl,steps=1):
    path=owner()+' › Port.tick'
    js.nero_enter(path)
    # The native hold is a single call with N identical setpoints. Splitting
    # its loop provides intermediate views without a new policy decision.
    yield ['target',[float(ctrl[0]),float(ctrl[7]-ctrl[8])],loc]
    for i in range(0,steps,20):
        n=min(20,steps-i)
        q=arr(js.nero_tick(path,n,*ctrl))
        yield ['step',int(n),loc]
    return q


def separate_any(motor,clouds):
    # Python disallows yield from inside a generator expression. Preserve the
    # local unpacking and any()'s early exit for the one sweep fallback.
    for k,cloud in clouds:
        if (yield from motor.separate(k,cloud)):
            return True
    return False


class Stops(ast.NodeTransformer):
    def visit_FunctionDef(self,node):
        self.generic_visit(node)
        if node.name in {'plan','clear','hold','move','separate','pick','scan','candidates','ik',
                          'pose','safe','follow','clear_fingers','protected','delivery','sweep',
                          'patches','high_surface','components','edges','sense','start_attempt'}:
            node.body.insert(0,ast.copy_location(ast.parse('_enter()').body[0],node))
        return node
    def visit_Call(self,node):
        key=node.func.attr if isinstance(node.func,ast.Attribute) else getattr(node.func,'id','')
        if node.lineno==192 and key=='any':
            call=ast.parse('_separate(A,C)',mode='eval').body
            return ast.copy_location(ast.YieldFrom(call),node)
        self.generic_visit(node)
        loc=ast.Tuple([ast.Constant(n) for n in (node.lineno,node.col_offset,node.end_col_offset)],ast.Load())
        if key=='tick':
            call=ast.Call(node.func,[loc,*node.args],node.keywords)
        elif key in ('patches','phase','report','pose','start_attempt','finish_attempt','delivery',
                     'protected','sweep','clear_fingers','safe') and (node.lineno>=96 and node.lineno!=215):
            call=ast.Call(ast.Name('_observed',ast.Load()),[loc,ast.Constant(key),node.func,*node.args],node.keywords)
        elif key in ('hold','move','pick','scan','plan','sense'):
            call=node
        else:
            return node
        return ast.copy_location(ast.YieldFrom(call),node)


env={'__name__':'nero_policy','_observed':observed,'_enter':enter,'_separate':separate_any}
tree=Stops().visit(ast.parse(raw,filename=SOURCE))
exec(compile(ast.fix_missing_locations(tree),SOURCE,'exec'),env)


class Port:
    dt=.001
    tick=tick
    def __init__(self,info):
        self.home=np.array(info['home'])
        self.bin=np.array(info['bin'])
        self.arm=Model(info)
        self.sigma=info['sigma']
        self.count=info['count']
        self.rng=np.random.default_rng(info['seed'])
        self.detail_rng=np.random.default_rng(np.random.SeedSequence([info['seed'],7]))
    @property
    def now(self):
        return js.nero_clock()*.001
    def sense(self,which='wrist',detail=False):
        if which!='wrist':
            raise ValueError(which)
        rng=self.detail_rng if detail else self.rng
        z,xyz,rot=js.nero_depth(owner()+' › Port.sense',bool(detail))
        shape=(540,960)
        # The author's scorer consumes a permutation, then discards the mask
        # before the policy receives any input. Advance the same noise stream.
        rng.permutation(self.count)
        depth=arr(z).reshape(shape)+rng.normal(0,self.sigma,shape)
        js.nero_image(depth.ravel())
        yield ['sense',bool(detail),[where()]]
        return depth,None,info_focal,arr(xyz),arr(rot).reshape(3,3)
    def phase(self,name):
        js.nero_phase(name)
    def report(self,**kw):
        js.nero_report(json.dumps(kw))
    def start_attempt(self,pixels,info):
        js.nero_begin(pixels.astype('uint32'),json.dumps(info,default=lambda v:v.tolist()))
    def finish_attempt(self):
        js.nero_end()


def begin(text):
    global gen,info_focal
    info=json.loads(text)
    info_focal=info['focal']
    port=Port(info)
    gen=env['clear'](port,min(18,2*port.count+2),'wrist')


def resume():
    event=next(gen,None)
    return json.dumps(event) if event is not None else ''
