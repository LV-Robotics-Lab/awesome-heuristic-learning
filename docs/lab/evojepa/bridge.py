"""Pause the two MIT policies at measured events in the gallery worker."""
import ast
import json
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace as Bag, CodeType

import js
import numpy as np


class Sensor:
    """Adapter for the 399c409 camera and the gallery's live WebGL renderer."""
    def __init__(self, model, height, width):
        if (height,width)!=(840,1280):
            raise ValueError('Unexpected camera size')
        self.model=model

    def update_scene(self, data, camera):
        self.c=camera

    def render(self):
        m=self.model
        c=self.c
        light=m.vis.headlight
        if (m.vis.quality.offsamples or light.specular.any() or m.light_castshadow.any()
                or m.light_specular.any() or tuple(m.light_dir[0])!=(0.,0.,-1.)
                or m.light_type[0]!=1 or m.light_diffuse[0,0]!=.55):
            raise ValueError('Unexpected lighting')
        pixels=js.evo_camera(chain(sys._getframe()),*c.lookat,float(c.distance),
            float(c.azimuth),float(c.elevation),float(m.vis.global_.fovy),
            *light.ambient,float(light.diffuse[0]))
        return np.asarray(pixels.to_py(),dtype=np.uint8).reshape(840,1280,3)


def optics():
    light=Bag(ambient=np.zeros(3),diffuse=np.zeros(3),specular=np.zeros(3))
    vis=Bag(quality=Bag(),headlight=light,global_=Bag())
    return Bag(vis=vis,light_castshadow=np.zeros(1),light_specular=np.zeros((1,3)),
               light_type=np.zeros(1),light_dir=np.zeros((1,3)),light_diffuse=np.zeros((1,3)))


def dump(value):
    return json.dumps(value,allow_nan=False,separators=(',',':'))


def mark(kind,node):
    span=node.col_offset,node.end_col_offset if node.lineno==node.end_lineno else 10000
    return ast.copy_location(ast.Expr(ast.Yield(ast.Constant((kind,node.lineno,*span)))),node)


class Stops(ast.NodeTransformer):
    """Preserve assignment right sides, both observations and the arm order.

    The original zip gets exactly two poses lazily. Split out the generator so
    its measurement stops can pass through command before the next pose.
    """
    def __init__(self,new):
        self.new=new
        self.markers={7:'desk',10:'extreme',21:'edge',23:'corners',27:'matrix',30:'top'}
        self.markers.update(({31:'inverse',32:'groups',34:'mask',36:'project',
            42:'box',46:'axis',69:'pair',79:'segment',82:'queue',84:'target',85:'batch'}
            if new else {33:'mask',35:'project',40:'box',44:'axis',62:'init',
                          64:'pair',71:'segment',74:'queue',76:'target',77:'batch'}))
        self.outer=71 if new else 66
        self.hit=set()

    def visit_FunctionDef(self,node):
        if node.name not in ('observe','command'):
            return node
        return self.generic_visit(node)

    def stopped(self,node):
        n=node.lineno
        if n not in self.markers or self.markers[n]=='segment':
            return node
        if self.markers[n]=='batch' and not isinstance(node.targets[0],ast.Name):
            return node
        assert n not in self.hit,(n,self.hit)
        self.hit.add(n)
        return [node,mark(self.markers[n],node)]

    visit_Assign=stopped
    visit_AugAssign=stopped
    visit_Expr=stopped

    def visit_For(self,node):
        node=self.generic_visit(node)
        if self.markers.get(node.lineno)=='segment':
            self.hit.add(node.lineno)
            return [node,mark('segment',node)]
        if node.lineno!=self.outer:
            return node
        assert isinstance(node.iter,ast.Call) and node.iter.func.id=='zip'
        stream=node.iter.args.pop()
        assert stream.func.id=='observe'
        assign=ast.Assign([ast.Name('_observer',ast.Store())],stream)
        # Each real observe yield is consumed by the same iteration as before.
        pose=node.target.elts.pop()
        resume=ast.YieldFrom(ast.Call(ast.Name('_take',ast.Load()),[ast.Name('_observer',ast.Load())],[]))
        node.body.insert(0,ast.copy_location(ast.Assign([pose],resume),node))
        return [ast.copy_location(assign,node),node]


def take(observer):
    """Forward only inserted probes. Stop each time observe yields a real pose."""
    global observation
    observation=observer
    for packet in observer:
        if isinstance(packet[0],str):
            yield packet
        else:
            yield ('pose',*pose_line,packet)
            return packet
    raise RuntimeError('Missing pose')


names={}
lines=[]
waypoints=[]
libraries={'where','polyfit','inv','solve','linspace','argmax','argmin','cross','angle','ptp',
           'exp','roll','norm','clip','transpose','mean','next','pop','arange','reshape','array'}


def chain(frame,last=None):
    names_in_order=[last] if last else []
    while frame:
        if tag:=names.get(id(frame.f_code)):
            names_in_order.append(tag)
        frame=frame.f_back
    return ' › '.join(reversed(names_in_order))


def record(code,offset):
    frame=sys._getframe(1)
    if code.co_name=='joints':
        waypoints.append(list(map(float,frame.f_locals['p'])))
    js.evo_enter(chain(frame))


def visit(code,line):
    n=-line if code.co_filename=='/eye.py' else line
    if not lines or lines[-1]!=n:
        lines.append(n)


def library(code,offset,target,arg):
    name=getattr(target,'__name__',None)
    if name in libraries:
        js.evo_enter(chain(sys._getframe(1),name))


def register(code,prefix=''):
    events=sys.monitoring.events
    for sub in code.co_consts:
        if not isinstance(sub,CodeType):
            continue
        name=sub.co_name
        if name.startswith('<'):
            name=name[1:-1]+'@'+str(sub.co_firstlineno)
        names[id(sub)]=prefix+sub.co_qualname if sub.co_name==name else prefix+name
        flags=events.PY_START|events.LINE
        if name!='joints':
            flags|=events.CALL
        sys.monitoring.set_local_events(tool,sub,flags)
        register(sub,prefix)


def setup(file,validation):
    global tool,cam,Policy,Reference,pose_line,source_lines
    code=Path('/'+file).read_text()
    source_lines=code.splitlines()
    # Apply exactly the import substitution from solve_jepa/prepare.py.
    camera=Path('/eye.py').read_text().replace('from brain import *',
        'from math import atan, cos, degrees, pi; from numpy import array as A')
    mj=ModuleType('mujoco')
    mj.Renderer=Sensor
    mj.MjvCamera=lambda:Bag(lookat=np.zeros(3))
    sys.modules['mujoco']=mj
    camera_code=compile(camera,'/eye.py','exec')
    eye={}
    exec(camera_code,eye)
    tree=ast.parse(code,filename='/'+file)
    pose,=[node for node in ast.walk(tree) if isinstance(node,ast.Yield)]
    pose_line=pose.lineno,pose.col_offset,pose.end_col_offset
    stops=Stops(file=='solution.py')
    tree=ast.fix_missing_locations(stops.visit(tree))
    assert set(stops.markers)==stops.hit
    instrumented=compile(tree,'/'+file,'exec')
    scope={'_take':take}
    exec(instrumented,scope)
    Policy=scope['Policy']
    Reference=None
    if validation:
        clean={}
        exec(compile(code,'/unmodified/'+file,'exec'),clean)
        Reference=clean['Policy']
    monitor=sys.monitoring
    tool=next(i for i in range(5,-1,-1) if monitor.get_tool(i) is None)
    monitor.use_tool_id(tool,'evocode')
    monitor.register_callback(tool,monitor.events.PY_START,record)
    monitor.register_callback(tool,monitor.events.LINE,visit)
    monitor.register_callback(tool,monitor.events.CALL,library)
    register(instrumented)
    register(camera_code,'eye.')
    for fn in [Sensor.render,Sensor.update_scene]:
        names[id(fn.__code__)]=fn.__qualname__
        monitor.set_local_events(tool,fn.__code__,monitor.events.PY_START)
    cam=eye['Camera'](optics())
    return dump({'python':sys.version.split()[0],'numpy':np.__version__})


def reset(seed,initial):
    global policy,reference,image,active,observation
    cam.n=0
    cam.reset(int(seed))
    policy=Policy()
    policy.previous=np.array(json.loads(initial))
    reference=None
    if Reference:
        reference=Reference()
        reference.previous=policy.previous.copy()
    image=active=observation=None
    waypoints.clear()
    lines.clear()


def need():
    lines.clear()
    answer=policy.need()
    if reference and answer!=reference.need():
        raise ValueError('Unexpected image timing')
    return dump([answer,lines,policy.t])


def see(time):
    global image
    lines.clear()
    image=cam.view(Bag(time=time)).copy()
    return dump([cam.n,lines])


def metric(packet):
    kind,line,u,v,*extra=packet
    e={'kind':kind,'source':line,'span':[u,min(v,len(source_lines[line-1]))]}
    layer=b''
    if kind in ('pair','segment','queue','init','target','batch'):
        state=active.gi_frame.f_locals
        if kind=='pair':
            e['ids']=list(state['ids'])
        elif kind=='segment':
            path=state['path']
            e.update(id=state['i'],arm=state['s'],count=len(path),length=state['k'],
                     endpoint=list(map(float,state['end'])),q=list(map(float,path[-1])),
                     points=waypoints.copy())
            if len(waypoints)!=state['k']:
                raise ValueError('Number of inverse kinematics calls changed')
            waypoints.clear()
        elif kind=='queue':
            e['count']=len(state['arms'][0])
        elif kind=='init':
            e['count']=len(policy.queue)
        elif kind=='target':
            e['q']=list(map(float,state['q']))
        else:
            e['head']=state['out'][:,[0,8]].tolist()
        return e,layer
    state=observation.gi_frame.f_locals
    if kind=='desk':
        e['count']=int(state['m'].sum())
        layer=state['m'][::3,::3].astype('u1').tobytes()
    elif kind=='extreme':
        e['corners']=[[int(x.real),int(x.imag)] for x in state['q']]
    elif kind=='edge':
        e['j']=state['j']
        e['line']=list(map(float,state['lines'][-1]))
        e['count']=int(state['k'].sum())
    elif kind=='corners':
        e['corners']=(state['p']+[639.5,419.5]).tolist()
    elif kind in ('matrix','top','inverse'):
        e['matrix']=state['inv' if kind=='inverse' else 'H'].tolist()
    elif kind=='groups':
        e['counts']=[int(m.sum()) for m in state['masks']]
    else:
        e['id']=state['i']
        if kind=='mask':
            e['count']=int(len(state['x']))
            layer=(state['x']+1280*state['y']).astype('<u4').tobytes()
        elif kind=='project':
            points=state['z']
            e['center']=[float(points.real.mean()),float(points.imag.mean())]
        elif kind in ('box','axis'):
            e['angle']=float(state['a'])
            if kind=='box':
                e['count']=int(len(state['angles']))
        elif kind=='pose':
            xy,angle,y=extra[0]
            e['pose']=[float(xy.real),float(xy.imag),float(angle),float(y)]
        else:
            raise ValueError(kind)
    return e,layer


def resume():
    global active,image,observation
    lines.clear()
    if active is None:
        active=policy.command(image)
    try:
        packet=next(active)
    except StopIteration as stop:
        rows=stop.value
        if rows.shape!=(5,16) or not np.isfinite(rows).all():
            raise ValueError('Invalid control batch')
        if reference and not np.array_equal(reference.command(image),rows):
            raise ValueError('Probe changed command at '+str(policy.t-1))
        image=active=observation=None
        e={'kind':'command','rows':rows.tolist(),'source':lines[-1]}
        layer=b''
    else:
        e,layer=metric(packet)
    e['visits']=lines
    return dump(e),layer
