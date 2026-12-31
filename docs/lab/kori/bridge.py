"""Expose only the 11M-ACT controller's MuJoCo calls to CPython in a worker."""
from pathlib import Path
from types import ModuleType, SimpleNamespace, CodeType
import json
import sys
import numpy as np
import js

def vec(buf):
    return np.asarray(buf.to_py(),dtype='f8')

class Pose:
    def __init__(self,index):
        self.id=index
        self.xpos=np.zeros(3)
        self.xmat=np.zeros(9)

    def copy(self,source):
        # play() retains views of positions and orientations across yields.
        # Replacing the arrays would freeze its feedback at the first read.
        self.xpos[:]=source[:3]
        self.xmat[:]=source[3:12]

class Data:
    def __init__(self,model):
        self.qpos=model.initial.copy()
        self.ctrl=np.zeros(16)
        self.bodies={}
        self.sites={}

    def body(self,name):
        if name not in self.bodies:
            self.bodies[name]=Pose(model.bodies[name])
        return self.bodies[name]

    def site(self,name):
        if name not in self.sites:
            self.sites[name]=Pose(model.sites[name])
        return self.sites[name]

def kinematics(m,d):
    # pose_src.py reuses the same IK workspace for both tools. Recompute
    # once, then refresh each cached MuJoCo view without replacing its arrays.
    js.kori_kin(*d.qpos)
    for body in d.bodies.values():
        body.copy(vec(js.kori_link(body.id)))

def com(m,d):
    js.kori_com()

def jac(m,d,pos,rot,w,body):
    blocks=vec(js.kori_jac(body,*w)).reshape(6,m.nv)
    pos[:]=blocks[:3]
    rot[:]=blocks[3:]

module=ModuleType('mujoco')
module.MjData=Data
module.mj_kinematics=kinematics
module.mj_comPos=com
module.mj_jac=jac
sys.modules[module.__name__]=module
source=compile(Path('/controller.py').read_bytes(),'/controller.py','exec')
entry=ModuleType('controller')
exec(source,vars(entry))

# Monitor the original code objects. A function is reported only if CPython
# starts or resumes its frame. A call to solve is visible only on IK iterations
# which actually reach the linear solve.
monitor=sys.monitoring
tool=monitor.PROFILER_ID
monitor.use_tool_id(tool,'11M-ACT')
events=monitor.events
labels={}
native={id(Data.body):'d.body',id(Data.site):'d.site',id(kinematics):'mj_kinematics',
        id(com):'mj_comPos',id(jac):'mj_jac',id(np.linalg.solve):'np.linalg.solve',
        id(np.linalg.norm):'np.linalg.norm',id(np.clip):'np.clip',id(Data):'MjData'}
visited=[]

def report(frame,names):
    while frame and frame.f_code in labels:
        names.append(labels[frame.f_code])
        frame=frame.f_back
    if names:
        js.kori_enter(' › '.join(reversed(names)))

def enter(code,offset):
    report(sys._getframe(1),[])

def call(code,offset,func,arg):
    name=native.get(id(getattr(func,'__func__',func)))
    if name:
        report(sys._getframe(1),[name])

def line(code,n):
    if not visited or visited[-1]!=n:
        visited.append(n)

def monitor_code(code):
    for child in code.co_consts:
        if isinstance(child,CodeType):
            name=child.co_name
            labels[child]=name+'@'+str(child.co_firstlineno) if name=='N' else name
            monitor.set_local_events(tool,child,events.PY_START|events.PY_RESUME|events.CALL|events.LINE)
            monitor_code(child)

monitor.register_callback(tool,events.PY_START,enter)
monitor.register_callback(tool,events.PY_RESUME,enter)
monitor.register_callback(tool,events.CALL,call)
monitor.register_callback(tool,events.LINE,line)
monitor_code(source)

def begin(meta):
    global driver,model,data,poses
    fields=json.loads(meta)
    model=SimpleNamespace(nv=fields['nv'],initial=np.array(fields['initial']),
                          jnt_range=np.array(fields['range']).reshape(-1,2),
                          bodies=fields['bodies'],sites=fields['sites'])
    data=Data(model)
    poses=[data.body(name) for name in fields['observe']]+[data.site('R')]
    driver=entry.play(fields['task'],model,data)
    visited.clear()

def command(inputs):
    raw=vec(inputs)
    data.ctrl[:]=raw[:16]
    for pose,state in zip(poses,raw[16:].reshape(-1,12),strict=True):
        pose.copy(state)
    visited.clear()
    action=next(driver)
    frame = driver
    while getattr(frame, 'gi_yieldfrom', None) is not None:
        frame = frame.gi_yieldfrom
    at = frame.gi_frame.f_lineno if getattr(frame, 'gi_frame', None) else None
    return json.dumps((action.tolist(),visited,at),allow_nan=False,separators=(',',':'))
