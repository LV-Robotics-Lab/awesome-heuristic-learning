"""Suspend selected statements of the release, recording the stack between stops."""
import ast
import copy
import functools
import gc
import importlib.machinery as loader
import json
from pathlib import Path
import sys
import numpy as np
import mujoco as mj


# Add generator siblings for this one call chain. Planning rollouts, which
# must return synchronously, continue to use the original step methods.
CHAIN = {
    'simulation': ('Simulation','run',{79,84,86,87,92,94,95,96,100,110,113,115,117,120}),
    'navigation.guard': ('WebTracker','step',set()),
    'motion.control': ('Tracker','step',set()),
    'hl_nav.policy': ('WebTracker','step',set()),
    'hl_rooms.stack': ('Tracker','step',set()),
    'hl_clean.stack': ('Tracker','step',{63}),
    'hl.stack': ('Tracker','step',{35,46,51,53,57}),
    'plant': ('Plant','step',{299,300,305})
}
stack=[]
edges={}
current=None
sim=None


def enter(label):
    stack.append(label)
    path=' › '.join(stack)
    edges[path]=edges.get(path,0)+1


def track(label, generator=False):
    def bind(fn):
        @functools.wraps(fn)
        def call(*args, **kw):
            enter(label)
            try:
                return fn(*args, **kw)
            finally:
                stack.pop()

        @functools.wraps(fn)
        def stream(*args, **kw):
            enter(label)
            try:
                return (yield from fn(*args, **kw))
            finally:
                stack.pop()
        return stream if generator else call
    return bind


class Stops(ast.NodeTransformer):
    def __init__(self,lines):
        self.lines=set(lines)

    def visit_Call(self,node):
        if isinstance(node.func,ast.Attribute) and node.func.attr in ('step','sense'):
            node.func.attr='live_'+node.func.attr
            return ast.copy_location(ast.YieldFrom(node),node)
        return node

    def visit(self,node):
        item=super().visit(node)
        if isinstance(node,ast.stmt) and node.lineno in self.lines:
            self.lines.remove(node.lineno)
            mark=ast.parse(f'yield {node.lineno}, locals()').body[0]
            return [item,ast.copy_location(mark,node)]
        return item


# Record selected named Python calls. Ignore properties, local closures,
# NumPy internals and the drawing pass. A planner can call a simulator,
# so raw mj_step counts include much more than the four physical steps.
TRACK={'plan','control','sense','landing','batch','predict','replay','preview','traverse',
       'sprint','start','cross','reset','refresh','_fields','place','walk','build_model',
       'measure','step','draw','pd','observe','world','control','footsteps','tilt_of',
       'check_turn','align','gait','flight','act','watch','approach','sprint_feedback',
       'contact_force_matrix','max_point_force','prediction_model','_write','finite',
       'footholds','schedule','tour','rollout','get_route','follow_supports','reference'}


def decorate(node,label,gen=False):
    node.decorator_list.append(ast.Call(ast.Name('_nav_track',ast.Load()),
                              [ast.Constant(label),ast.Constant(gen)],[]))


def patch(src,file,key):
    tree=ast.parse(src,file)
    cls,method,lines=CHAIN.get(key,(None,None,set()))
    done=0
    def process(parent,qual):
        nonlocal done
        for node in list(parent.body):
            if not isinstance(node,ast.FunctionDef):
                continue
            label=f'{key}.{qual}{node.name}'
            sensing=label=='hl_rooms.stack.Balance.sense'
            if sensing or (qual==str(cls)+'.' and node.name==method):
                live=copy.deepcopy(node)
                live.name='live_'+node.name
                transform=Stops({88,89} if sensing else lines)
                transform.visit(live)
                if transform.lines:
                    raise ValueError((key,transform.lines))
                decorate(live,label,True)
                parent.body.append(live)
                done+=1
            if node.name in TRACK and not node.decorator_list:
                decorate(node,label)
    process(tree,'')
    for node in tree.body:
        if isinstance(node,ast.ClassDef):
            process(node,node.name+'.')
    if done!=int(key in CHAIN)+int(key=='hl_rooms.stack'):
        raise RuntimeError(key)
    return compile(ast.fix_missing_locations(tree),file,'exec')


class Instrument(loader.SourceFileLoader):
    def exec_module(self,mod):
        mod._nav_track=track
        exec(patch(self.get_data(self.path),self.path,self.name[6:]),mod.__dict__)


class Local:
    def find_spec(self,name,path,target=None):
        if not name.startswith('g1nav.'):
            return
        spec=loader.PathFinder.find_spec(name,path)
        if spec and spec.origin.endswith('.py'):
            spec.loader=Instrument(name,spec.origin)
        return spec


def prepare():
    sys.meta_path.insert(0,Local())
    for name in list(vars(mj)):
        if name.startswith(('mj_','mju_')) or name in ('cost','simulate'):
            key='forecast.cc' if name=='cost' else 'rollout.cc' if name=='simulate' else 'mujoco'
            setattr(mj,name,track(key+'.'+name)(getattr(mj,name)))
    mj.bind()
    from g1nav.simulation import Simulation
    return Simulation


Simulation=prepare()


def close():
    global sim,current
    if current is not None:
        current.close()
    sim=current=None
    gc.collect()
    assert not stack
    edges.clear()


def start(name,seed,speed,mode,plain=False):
    global sim,current,cycle,substep,peaks,elapsed
    from g1nav.scenes import generate
    raw=json.loads(Path('/spec.json').read_text())
    scene=raw['scene']
    # The arm64 generator can differ from Wasm by an ulp in rng.uniform.
    # Check each draw and use the exact coordinates of the compiled model.
    def matches(a,b):
        if isinstance(a,dict):
            return a.keys()==b.keys() and all(matches(v,b[k]) for k,v in a.items())
        if isinstance(a,list):
            return len(a)==len(b) and all(matches(x,y) for x,y in zip(a,b))
        return abs(a-b)<1e-14
    assert matches(scene,generate(name,seed))
    mj.install(raw['m'],scene)
    sim=Simulation(scene,seed=seed,speed=speed,mode=mode)
    cycle=1
    substep=elapsed=0
    peaks=[0.,0.]
    edges.clear()
    if plain:
        return json.dumps(sim.run().as_dict(),allow_nan=False)
    current=sim.live_run()


def returns(scan):
    def image(z):
        if z is None:
            return None
        return [*z.shape,np.nan_to_num(z*1000,nan=0.).round().astype('<u2').tobytes().hex()]
    return [scan.origin.tolist(),scan.rotation.ravel().tolist(),image(scan.depth_m),image(scan.lidar_m)]


def advance():
    global cycle,substep,peaks,elapsed
    result=None
    try:
        line,l=next(current)
        owner=' › '.join(stack)
    except StopIteration as end:
        result=end.value.as_dict()
        line,l,owner=126,{},'simulation.Simulation.run'
    p=sim.plant
    v={}
    if line==79:
        cycle=l['tick']+1
        v.update(q=p.data.qpos.tolist(),goal=l['goal'].tolist(),goalIndex=l['reached'],limit=l['min_ticks'],
                 path=l['route'].path.tolist(),hold=0)
    elif line==84:
        cycle=l['tick']+1
        substep=elapsed=0
        v.update(input=l['q'][:7].tolist(),sub=0)
    elif line==86:
        v['path']=l['route'].path.tolist()
    elif line==87:
        v.update(motion=l['planner'].motion,loads=len(l['pending'].loads),due=l['tick']+10)
    elif line==92:
        v['applied']=l['planner'].motion
    elif line==94:
        v.update(age=l['packet'][1],active=l['active'] is not None)
    elif line==63:
        v.update(scan=returns(l['self'].scan),frame=l['self'].rig.frames)
    elif line==88:
        gap=float(l['gap'])
        point=None
        if np.isfinite(gap):
            # When distances tie, mark one of the actual points at this gap.
            hit=np.flatnonzero(l['band'] & (l['side']==gap))[0]
            point=l['cloud'][hit].tolist()
        v.update(flank=int(l['j']),nearby=len(l['near']),
                 gap=gap if point is not None else None,hit=point)
    elif line==89:
        v.update(near=l['self'].near.tolist())
    elif line==35:
        v['noise']=l['n'][58:61].tolist()
    elif line==46:
        v['quat']=l['orientation'].tolist()
    elif line in (51,53):
        elapsed=0
        v.update(u=l['u'].tolist(),pred=0)
    elif line==57:
        elapsed+=1
        v.update(pred=elapsed,estimate=l['d'].qpos[:3].tolist())
    elif line==95:
        v['target']=l['target'].tolist()
    elif line==299:
        v.update(tau=p.data.ctrl.tolist(),servo=substep+1)
    elif line==300:
        substep+=1
        v.update(sub=substep,q=p.data.qpos.tolist(),time=(cycle-1)*.02+substep*.005)
    elif line==305:
        v.update(point=float(l['single']),contacts=p.data.ncon)
    elif line==96:
        v['reset']=bool(l['cap']['reset'])
    elif line==100:
        peaks=[max(peaks[0],float(l['cap']['point_force_n'])),max(peaks[1],float(l['force']))]
        v.update(pair=float(l['force']),peaks=peaks)
    elif line in (110,113):
        v.update(status=l['status'])
    elif line==115:
        v.update(distance=float(l['distance']))
    elif line==117:
        v.update(speed=float(l['speed']),hold=int(l['held']))
    elif line==120:
        v.update(passed=l['reached'])
    elif line==126:
        v.update(status=result['status'],result=result)
    else:
        raise RuntimeError(line)
    out=json.dumps([cycle,line,owner,list(edges.items()),v],allow_nan=False,separators=(',',':'))
    edges.clear()
    return out
