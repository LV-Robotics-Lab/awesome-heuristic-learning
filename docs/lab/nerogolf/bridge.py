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


def observed(loc,key,fn,*args,**kwargs):
    if key in ('phase','report','finish_attempt'):
        js.nero_enter(owner()+' › Port.'+key)
    if key=='patches':
        js.nero_enter(owner()+' › scipy.ndimage.label')
    result=fn(*args,**kwargs)
    if key=='report' and 'mismatch_mm' in kwargs:
        residuals(sys._getframe(1).f_locals)
    if key=='patches':
        labels,value=result
        js.nero_groups(labels.astype('uint16').ravel())
        value=int(value)
    elif key=='pose':
        value=[result is not None,round(1000*args[0][0],1),round(1000*args[0][1],1)]
    elif key in ('delivery','sweep','safe','clear_fingers'):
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


def residuals(values):
    # w.M projects points into the new view at golf.py:95.
    keep=values['K']
    x,y=values['I'][keep],values['J'][keep]
    predicted=-values['E'][keep,2]
    measured=values['T'][y,x]
    accepted=(measured-predicted)>-.006
    ids=(y[accepted]*values['Y']+x[accepted]).astype('uint32')
    js.nero_residuals(ids,measured[accepted],predicted[accepted],values['D'],
                      float(values['Z']),len(values['f']),len(measured))


def clouds(loc,groups,threshold,target):
    js.nero_enter(owner())
    yield ['clouds',{'sizes':[len(p) for _,p in groups[0]],'floor':float(threshold*1000),
                     'target':target.tolist()},loc]
    return groups


def decision(loc,key,cond):
    # A skipped candidate must leave the generator at the very same continue.
    if cond:
        js.nero_enter(owner())
        yield ['skip',key,loc]
    return cond


def clear_scores(cloud):
    # One active x() generator. Retain only diagnostic values and references
    # to its actual output arrays, never any new inputs for the policy.
    global first_offer
    first_offer=True
    samples.clear()
    js.nero_cloud(cloud.ravel())


def minimum(fn,values):
    js.nero_enter(owner()+' › '+fn.__name__)
    return fn(values)


def ranking(fn,values):
    js.nero_enter(owner()+' › '+fn.__name__)
    return fn(values)


def remember(item,n,ends,offset,center):
    # Capture only values already computed by this candidate's expression.
    raw,index,depth,grip=item
    samples[index]=(n,ends,offset,center,raw,depth)
    return item


def offered(value,ranking):
    global offer,first_offer
    cost,raw,index=ranking
    xy,axis,z,height,gap,shift,_=value
    n,ends,offset,center,base,depth=samples[index]
    r=np.hypot(ends,offset)
    offer=dict(n=n.tolist(),r=r.tolist(),cost=float(cost),width=float(ends[1]-ends[0]),
               center=center.tolist(),ends=ends.tolist(),offset=int(offset),
               base=float(base),depth=float(depth),
               xy=xy.tolist(),axis=axis.tolist(),z=float(z),gap=float(gap),
               shift=shift.tolist(),height=float(height),candidates=len(samples))
    if not first_offer:
        js.nero_enter(owner())
    first_offer=False
    return value


def rank(index):
    # The first x() resume scores the whole cloud before returning its first
    # candidate. Subsequent resumes only yield the next entry of the same sort.
    if index==0:
        yield ['rank',dict(offer,index=index),score_loc]
    else:
        yield ['offer',dict(offer,index=index),offer_loc]


def separate_any(motor,clouds):
    # "yield from" is unavailable in comprehensions. Match any()'s early exit.
    for k,cloud in clouds:
        if (yield from motor.L(k,cloud)):
            return True
    return False


def call(name,*args):
    return ast.Call(ast.Name('_'+name,ast.Load()),list(args),[])


def location(node):
    return ast.Tuple([ast.Constant(w) for w in (node.lineno,node.col_offset,node.end_col_offset)],ast.Load())


class Stops(ast.NodeTransformer):
    # Only the pinned golf.py source, checked before running this adapter.
    def visit_FunctionDef(self,node):
        self.generic_visit(node)
        if 7<=node.lineno<=146:
            node.body.insert(0,ast.copy_location(ast.Expr(call('enter')),node))
        if node.name=='x':
            node.body.insert(0,ast.copy_location(ast.Expr(call('clear_scores',ast.Name('b',ast.Load()))),node))
        return node

    def visit_For(self,node):
        self.generic_visit(node)
        if node.lineno==127:
            node.body.insert(0,ast.copy_location(ast.parse('yield from _rank(c)').body[0],node))
        return node

    def visit_AugAssign(self,node):
        self.generic_visit(node)
        if node.lineno==110:
            item=node.value.elts[0]
            node.value.elts[0]=ast.copy_location(call('remember',item,*[ast.Name(x,ast.Load()) for x in 'oIGc']),item)
        return node

    def visit_Yield(self,node):
        global offer_loc
        self.generic_visit(node)
        if node.lineno==111:
            offer_loc=(111,node.col_offset,node.end_col_offset)
            node.value=call('offered',node.value,ast.Name('q',ast.Load()))
        return node

    def visit_Return(self,node):
        self.generic_visit(node)
        if node.lineno==146:
            fn=call('clouds',location(node),node.value,ast.Name('g',ast.Load()),
                    ast.parse('D.t',mode='eval').body)
            node.value=ast.copy_location(ast.YieldFrom(fn),node)
        return node

    def visit_If(self,node):
        self.generic_visit(node)
        if node.lineno in (128,132,136):
            node.test=ast.copy_location(ast.YieldFrom(call('decision',location(node.test),
                                               ast.Constant(node.lineno),node.test)),node.test)
        return node

    def visit_Call(self,node):
        key=node.func.attr if isinstance(node.func,ast.Attribute) else getattr(node.func,'id','')
        row=node.lineno
        global score_loc
        if row==110 and key=='B' and len(node.args)==1 and isinstance(node.args[0],ast.BinOp) and isinstance(node.args[0].op,ast.Div):
            return ast.copy_location(call('minimum',node.func,*node.args),node)
        if row==111 and key=='a':
            self.generic_visit(node)
            if isinstance(node.args[0],ast.GeneratorExp):
                score_loc=(111,node.col_offset,node.end_col_offset)
            return ast.copy_location(call('ranking',node.func,*node.args),node)
        if row==142 and key=='any':
            return ast.copy_location(ast.YieldFrom(ast.parse('_separate(A,B)',mode='eval').body),node)
        self.generic_visit(node)
        label={(90,'H'):'sweep',(91,'E'):'safe',(133,'F'):'pose',
               (134,'G'):'clear_fingers',(137,'I'):'delivery',(146,'label'):'patches'}.get((row,key))
        if key in ('tick','sense'):
            fn=ast.Call(node.func,[location(node),*node.args],node.keywords)
        elif label or (row!=147 and key in ('phase','report','start_attempt','finish_attempt')):
            fn=call('observed',location(node),ast.Constant(label or key),node.func,*node.args)
            fn.keywords=node.keywords
        elif ((row in (92,113,114,144) and isinstance(node.func,ast.Attribute) and key in ('c','J','K','M'))
              or (isinstance(node.func,ast.Name) and
                  (row==92 and key in ('C','G') or 94<=row<=101 and key in ('B','C','F')
                   or row in (114,117,121,123) and key in ('e','i')))):
            fn=node
        else:
            return node
        return ast.copy_location(ast.YieldFrom(fn),node)


samples={}
env={'__name__':'nero_golf','_separate':separate_any}
env.update({'_'+fn.__name__:fn for fn in (observed,enter,clear_scores,minimum,ranking,remember,offered,rank,decision,clouds)})
tree=Stops().visit(ast.parse(raw,filename=SOURCE))
exec(compile(ast.fix_missing_locations(tree),SOURCE,'exec'),env)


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
    def sense(self,loc,which='wrist',detail=False):
        if which!='wrist':
            raise ValueError(which)
        rng=self.detail_rng if detail else self.rng
        z,xyz,rot=js.nero_depth(owner()+' › Port.sense',bool(detail))
        shape=(540,960)
        # The author's scorer consumes a permutation, then discards the mask
        # before the policy receives any input. Advance the same noise stream.
        lut=1+rng.permutation(self.count)
        if not detail:
            self.audit_order=lut.tolist()
        depth=arr(z).reshape(shape)+rng.normal(0,self.sigma,shape)
        js.nero_image(depth.ravel())
        yield ['sense',bool(detail),loc]
        return depth,None,info_focal,arr(xyz),arr(rot).reshape(3,3)
    def phase(self,name):
        js.nero_phase(name)
    def report(self,**kw):
        js.nero_report(json.dumps(kw))
    def start_attempt(self,pixels,info):
        packet=dict(info,audit_order=self.audit_order)
        if 'index' in info:
            packet['rank']=info['index']
        js.nero_enter(owner()+' › Port.start_attempt')
        js.nero_begin(pixels.astype('uint32'),json.dumps(packet,default=lambda v:v.tolist()))
    def finish_attempt(self):
        js.nero_end()


def begin(text):
    global gen,info_focal
    samples.clear()
    info=json.loads(text)
    info_focal=info['focal']
    port=Port(info)
    gen=env['clear'](port,min(24,2*port.count+2),'wrist')


def resume():
    event=next(gen,None)
    return json.dumps(event) if event is not None else ''
