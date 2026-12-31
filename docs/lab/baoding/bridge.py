"""Execute the pinned Python controller with pauses after its own operations."""
import __future__
import ast
from dataclasses import dataclass
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import js
import numpy as np

ROOT=Path('/baoding')
CONTROL_DT=.02
__file__='/baoding/baoding_motion.py'
ORIGINS={}
EVENTS=sys.monitoring
TOOL=EVENTS.PROFILER_ID
EVENTS.use_tool_id(TOOL,'Baoding control')


def report(code, offset):
    names=[]
    f=sys._getframe(1)
    while f:
        if f.f_code in ORIGINS:
            names.append(ORIGINS[f.f_code])
        f=f.f_back
    if names:
        js.orbit_enter(' › '.join(reversed(names)))


def watch(f):
    code=f.__code__
    ORIGINS[code]=f.__qualname__
    EVENTS.set_local_events(TOOL,code,EVENTS.events.PY_START|EVENTS.events.PY_RESUME)


EVENTS.register_callback(TOOL,EVENTS.events.PY_START,report)
EVENTS.register_callback(TOOL,EVENTS.events.PY_RESUME,report)


def point(tag, expr, line):
    node=ast.parse(f'yield ({tag!r}, {expr})').body[0]
    return ast.increment_lineno(node,line-1)


class Pause(ast.NodeTransformer):
    """Only these frozen statement sites can emit a live trace event."""
    def __init__(self,file):
        self.file=file

    def visit_Assign(self,node):
        i=node.lineno
        if self.file=='baoding_policy.py':
            if i==527:
                return [node,point('plan','[self.mode, [targets[name] for name in self.joints]]',i)]
            if i==529:
                node.value=ast.copy_location(ast.YieldFrom(node.value),node.value)
        if self.file=='baoding_feedback.py':
            where={
                88:('compare','[tick, float(np.max(np.abs(slip)))]'),
                92:('risk','float(risk)*1000'),
                95:('intercept','bool(intercept)'),
                101:('brake','float(obs.t)'),
                110:('hold','len(targets)'),
                111:('error','float(self.error_mm)'),
                117:('motion','float(np.max(np.abs(motion)))*1000'),
                119:('touch','float(np.max(np.abs(motion)))*1000'),
                142:('correct','[len(updated),max(map(abs,updated.values()),default=0.)]')
            }
            if i in where:
                return [node,point(*where[i],i)]
        return node

    def visit_Return(self,node):
        if self.file=='baoding_feedback.py' and node.lineno==115:
            return [point('keep','True',115),node]
        return node

    def visit_For(self,node):
        self.generic_visit(node)
        if self.file=='baoding_feedback.py' and node.lineno==121:
            return [node,point('project','[len(ref.supports), len(delta)]',131)]
        return node


def select(file,names):
    source=(ROOT/file).read_text()
    tree=ast.parse(source,file)
    lines=[]
    selected=[]
    for node in tree.body:
        key=getattr(node,'name',None)
        if isinstance(node,ast.Assign) and isinstance(node.targets[0],ast.Name):
            key=node.targets[0].id
        if isinstance(node,ast.Assign) and isinstance(node.targets[0],ast.Tuple):
            key=node.targets[0].elts[0].id
        if isinstance(node,ast.AnnAssign) and isinstance(node.target,ast.Name):
            key=node.target.id
        if key in names:
            start=min([node.lineno]+[d.lineno for d in getattr(node,'decorator_list',[])])
            lines.extend(source.splitlines()[start-1:node.end_lineno]+[''])
            selected.append(node)
    if len(selected)!=len(names):
        raise ValueError('Unexpected source '+file)
    tree.body=selected
    tree=ast.fix_missing_locations(Pause(file).visit(tree))
    exec(compile(tree,file,'exec',flags=__future__.annotations.compiler_flag),globals())
    return '# '+file+'\n'+'\n'.join(lines)


motion_code=select('baoding_motion.py',{'TICKS','SETTLE','MIN_MM','DEFAULT_PAIR','diameter_mm',
                                         '_T','_BLEND','segment'})
feedback_code=select('baoding_feedback.py',{'FINGERS','Support','Sample','BallFeedback'})
orbit_code=select('baoding_policy.py',{'HOLD_POSE','FastOrbitPolicy'})
raw_code=motion_code+'\n'+orbit_code+'\n'+feedback_code


@dataclass
class BaodingConfig:
    ball_radius_m:float
    ball_b_radius_m:float
    palm_rpy:tuple


def prepare(request,actuators):
    global driver, names, refs, cursor, order
    driver=FastOrbitPolicy(40,50,plan=json.loads(request))
    names=driver.joints
    order=json.loads(actuators)
    refs=[]
    cursor=None
    return json.dumps([driver.duration_s,driver.targets.tolist()])


def observation(a):
    x=a['centers']
    v=a['velocity']
    r=a['regions']
    return SimpleNamespace(t=a['time'],ball_a_pos_palm=x[:3],ball_b_pos_palm=x[3:],
        ball_a_vel_palm=v[:3],ball_b_vel_palm=v[3:],ball_a_contacts=tuple(r[0]),
        ball_b_contacts=tuple(r[1]),balls_touching=a['touching'],
        hand_qpos={names[i]:a['joints'][i] for i in order})


class Contacts:
    """The frame is static and aligned. Each Jacobian comes from mj_jac at this contact."""
    def __init__(self,rows):
        self.records=rows
        self.geom_bodyid={}
        self.geom_region={}
        self.contact=[]
        self.palm_bid=1
        self.ball_a_gid,self.ball_b_gid=71,72
        self.xmat={1:np.eye(3)}
        self.geom_xpos={}
        self.nv=34
        self.keys={}
        for ball,gid,finger,body,pos,center,values in rows:
            self.geom_bodyid[gid]=body
            self.geom_region[gid]=finger
            self.geom_xpos[ball]=np.array(center)
            c=SimpleNamespace(pos=np.array(pos),geom=(ball,gid))
            self.keys[id(c.pos)]=values
            self.contact.append(c)

    def joint(self,name):
        return SimpleNamespace(dofadr=[names.index(name)])

    @staticmethod
    def mj_jac(model,data,matrix,rot,pos,body):
        matrix[:]=np.asarray(data.keys[id(pos)]).reshape(3,34)


mujoco=Contacts


def capture(text):
    a=json.loads(text)
    scene=Contacts(a['supports'])
    sample=Sample.capture(observation(a),scene,scene,scene)
    refs.append(sample)
    return len(sample.supports)


def begin(loop):
    global cursor
    if cursor:
        cursor.close()
    cursor=None
    driver.mode='SETTLE'
    driver.feedback=BallFeedback(refs) if loop else None
    return len(refs)


def advance(text):
    global cursor
    if text:
        if cursor is not None:
            raise RuntimeError('Step still active')
        cursor=driver.step(observation(json.loads(text)))
    try:
        event=next(cursor)
    except StopIteration as result:
        cursor=None
        out=result.value
        fb=driver.feedback
        event=('targets',[driver.mode,[out[n] for n in names],fb.corrections if fb else 0,
                          fb.brake_time if fb else None])
    return json.dumps(event,allow_nan=False,separators=(',',':'))


for f in (FastOrbitPolicy.step,FastOrbitPolicy._feedforward,BallFeedback.adjust,BallFeedback.reset,Sample.read):
    watch(f)
