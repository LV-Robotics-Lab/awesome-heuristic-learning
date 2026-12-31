"""Run the pinned RUHL policy and its own synthetic RGB regression cases."""
import ast
import dis
from hashlib import sha256
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

import cv2
import numpy as np
import scipy
from scipy.spatial.transform import Rotation

from RUHL import arm, dynamic_mem as mem
from RUHL.arm import chain, TIP
from RUHL.eyes import Camera, sides
from RUHL.motion import interpolate
from RUHL.policy import Agent
from RUHL.vision import VERTS

cv2.setNumThreads(1)
FOLDER=Path(mem.__file__).parent
BATCH='test_reference_batch_velocity_and_intercept'
TALL='test_tall_leader_clearance_and_phone_contact_clock'
RISE='test_extra_lift_clears_a_hanging_camera_without_reopening'
WHITE='test_cup_cue_ignores_dish_with_similar_print'
DISH='test_dish_grasp_follows_one_wall'
TESTS={
    'test_engine.py': ['observation','track'],
    'test_r14_dynmem.py': ['rig','tip'],
    'test_r36_conveyor.py': ['belt_scene','paint',BATCH,TALL,RISE],
    'test_w5_dynmem.py': ['dish',WHITE,DISH]
}
# No test discovery or parameter decorators are needed. The selected functions
# retain all source lines, fixture data and assertions. In a failure-only branch
# of the cup test unittest supplies the same fail(message) operation.
pytest=SimpleNamespace(fail=unittest.TestCase().fail)
for filename,selection in TESTS.items():
    file=FOLDER/filename
    text=file.read_text()
    lines=text.splitlines(True)
    for node in ast.parse(text).body:
        if isinstance(node,ast.FunctionDef) and node.name in selection:
            body='\n'*(node.lineno-1)+''.join(lines[node.lineno-1:node.end_lineno])
            exec(compile(body,str(file),'exec'),globals())
    assert all(name in globals() for name in selection)

def testcase(kind,direction):
    assert direction in (-1,1)
    if kind=='clear':return globals()[TALL],(direction*.0045,)
    if kind=='lift':return globals()[RISE],('left' if direction<0 else 'right',direction)
    if kind=='contrast':return globals()[WHITE],(direction*.004,)
    if kind=='dish':return globals()[DISH],(direction*.004,)
    assert kind in ('phone','display','cup','handle')
    return globals()[BATCH],(kind,.004 if direction>0 else -.0032)

def version():
    return json.dumps(dict(python=sys.version.split()[0],numpy=np.__version__,opencv=cv2.__version__,scipy=scipy.__version__))

# Snapshot only data already present in the fixture. Derive the view of the
# commanded joints outside tracing. It is never returned to the policy.
def pack_rgb(rgb):
    rgba=cv2.cvtColor(rgb,cv2.COLOR_RGB2RGBA).view('<u4').ravel()
    first=np.r_[0,1+np.flatnonzero(rgba[:-1]!=rgba[1:])]
    return dict(w=rgb.shape[1],h=rgb.shape[0],sha=sha256(rgb.tobytes()).hexdigest(),
                runs=np.stack((first,rgba[first]),axis=1).ravel().tolist())

def face(item):
    return dict(xy=item.xy.tolist(),h=float(item.h),box=list(cv2.boundingRect(item.contour)))

def vector(x):
    return np.asarray(x,float).tolist()

def arm_info(c,agent,side):
    q=agent.hold[side+'_arm_joint_state']
    frames=chain(q,c.robot[side])
    below=np.array([0,0,c.z])
    end,rot=frames[-1]
    return dict(q=vector(q),gap=float(agent.hold[side+'_ee_joint_state'][0]),
        links=[[*vector(p-below),*vector(r.ravel())] for p,r in frames],
        tcp=vector(end+TIP*rot[:,0]-below))

def camera_info(view):
    return dict(k=vector(view.K),r=vector(view.R),org=vector(view.org-[0,0,view.z]))

class Stopped(Exception):
    pass

class Watch:
    def __init__(self,target,direction,emit):
        self.target=target.__name__
        self.side='left' if direction<0 else 'right'
        self.emit=emit
        self.root=str(FOLDER)+'/'
        self.paths=[]
        self.frames={}
        self.paint={}
        self.last_image=None
        self.commands=0
        self.checks=0
        self.maxxy=0.
        self.sequence=0
        self.ik=0
        self.shots=0

    def picture(self,force=False):
        t=self.agent.frames
        if self.last_image==t and not force:return {}
        self.last_image=t
        self.shots+=1
        return dict(rgb=pack_rgb(self.c.rgb),objects=list(self.paint.get(t,[])),seen=int(t))

    def stop(self,frame,line,kind,**data):
        s=self.frames[frame]
        e=dict(kind=kind,file=s['file'],pos=line,owner=s['path'],idx=self.sequence,
               frame=int(self.agent.frames),commands=self.commands,
               calls=self.paths,**data)
        if kind=='done':e['last']=True
        self.paths=[]
        self.sequence+=1
        if not self.emit(e):raise Stopped()

    def enter(self,frame):
        code=frame.f_code
        key=code.co_name
        name=code.co_qualname.replace('.<locals>.','.')
        if key.startswith('<'):name=key[:-1]+'@'+str(code.co_firstlineno)+'>'
        elif key==self.target:name=key
        elif key=='solve_ik' or key=='chain':name='arm.'+key
        elif key=='interpolate':name='motion.interpolate'
        if frame in self.frames:return
        parent=self.frames.get(frame.f_back)
        path=(parent['path']+' › ' if parent else '')+name
        if self.paths and self.paths[-1]['path']==path:self.paths[-1]['n']+=1
        else:self.paths.append(dict(path=path,n=1))
        self.frames[frame]=dict(file=code.co_filename[len(self.root):],path=path,line=0)
        frame.f_trace_lines=key in (self.target,'observe','_conveyor_follow','match_and_pick_from_conveyor','interpolate')
        if key in ('paint','dish'):
            v=frame.f_locals
            self.paint.setdefault(self.agent.frames,[]).append(
                dict(name=v.get('kind','dish'),x=float(v['x']),y=float(v['y']),yaw=float(v.get('yaw',0.))))

    def completed(self,f,n,line):
        if n=='observe':
            if line==1522 and f.f_lineno==1523:
                self.stop(f,line,'items',items=[face(a) for a in f.f_locals['items']],**self.picture())
            elif line==1565:
                a=f.f_locals['self']
                self.stop(f,line,'cue',samples=len(a.reference.samples),velocity=vector(a.velocity))
            elif line==1599:
                v=f.f_locals
                self.stop(f,line,'score',xy=vector(v['a'].xy),cost=float(v['cost']),votes=vector(v['votes']))
        elif n=='match_and_pick_from_conveyor':
            if line==2296:
                m=f.f_locals['match']
                self.stop(f,line,'decision',matched=m is not None,xy=vector(m[0].xy) if m else None)
        elif n=='_conveyor_follow':
            if line==2237:
                v=f.f_locals
                self.stop(f,line,'track',xy=vector(v['xy']),predicted=vector(v['predicted']),velocity=vector(v['v']),
                    samples=len(v['track'].samples),tall=bool(v['tall_leader']),visible=len(v['visible']),
                    items=[face(a) for a in v['items']],**self.picture())
        elif n=='interpolate' and line==43:
            v=f.f_locals
            step=v['step']
            side=next(iter(step.goals))
            q,opening=step.goals[side]
            self.stop(f,line,'step',label=step.label,side=side,goal=vector(q),gap=float(opening),
                      length=int(v['n']),stay=int(step.stay),minimum=int(step.minimum),speed=float(step.speed))
        elif n==self.target:
            if line in (242,328,72):
                v=f.f_locals
                if line==242:
                    actual=v['pos'];target=v['target']
                elif line==328:
                    actual=v['pos'];target=[v['x'],v['y']]
                else:
                    actual=v['xyz'];target=[v['x']+v['speed']*v['elapsed'],v['y']]
                delta=actual[:2]-target
                error=float(np.max(np.abs(delta if line!=72 else delta[:1])))
                self.checks+=1
                self.maxxy=max(self.maxxy,error)
                self.stop(f,line,'check',tcp=vector(actual),reference=vector(target),delta=vector(delta),count=self.checks)
            elif line==223:
                v=f.f_locals
                self.stop(f,line,'speed',expected=float(v['vx']),velocity=vector(v['tracker'].velocity))
            elif line==357:
                self.stop(f,line,'preset',side=self.side,arm=arm_info(self.c,self.agent,self.side))
            elif line==60:
                self.stop(f,line,'dish',items=[face(f.f_locals['a'])],**self.picture(force=True))
            elif line==310:
                self.stop(f,line,'tall',items=[face(f.f_locals['phone'])],**self.picture(force=True))

    def returned(self,f,n,line,value):
        if n=='belt_scene' and value is not None:
            self.agent,self.c=value
            c=self.c
            views=dict(head=c,**c.wrists)
            self.stop(f,line,'setup',side=self.side,z=float(c.z),
                arms={s:arm_info(c,self.agent,s) for s in sides},
                cameras={s:camera_info(a) for s,a in views.items()},
                wrists={s:pack_rgb(a.rgb) for s,a in c.wrists.items()},**self.picture())
            # The head image is then painted at the same clock tick.
            self.last_image=None
        elif n=='_conveyor_flush':
            v=f.f_locals
            self.stop(f,line,'rail',height=vector(v['estimates']),edge=vector(v['head']),flush=bool(value),**self.picture())
        elif n=='observe' and value is not None:
            self.stop(f,line,'match',xy=vector(value[0].xy),velocity=vector(value[1]))
        elif n=='_conveyor_drop' and value is not None:
            v=f.f_locals
            self.stop(f,line,'plan',xy=vector(v['p']),velocity=vector(v['v']),grip=float(v['grip']),
                ticks=int(v['ticks']),wait=int(v['wait']),travel=int(v['travel']),
                approach=int(v['approach']),tall=bool(v['tall_leader']),steps=len(value[1]))
        elif n=='solve_ik':
            v=f.f_locals
            self.ik+=1
            self.stop(f,line,'ik',index=self.ik,solution=vector(value) if value is not None else None,
                point=vector(np.asarray(v['point'])-[0,0,self.c.z]),iterations=int(v.get('k',0)),
                residual=vector(v.get('delta',[])),rotation=vector(v.get('dr',[])))
        elif n=='interpolate' and isinstance(value,str):
            v=f.f_locals
            side=next(iter(v['step'].goals))
            self.commands+=1
            self.stop(f,line,'command',side=side,label=value,k=int(v['k']),factor=float(v['f']),
                portions=int(v['n']+v['step'].stay),arm=arm_info(self.c,self.agent,side))
        elif n=='chain' and f.f_back.f_code.co_name=='tip' and value is not None:
            p,r=value[-1]
            self.stop(f,line,'fk',tcp=vector(p+TIP*r[:,0]-[0,0,self.c.z]),rotation=vector(r.ravel()))
        elif n=='_conveyor_follow' and isinstance(value,(bool,np.bool_)):
            self.stop(f,line,'hold',holding=bool(value),**self.picture())
        elif n==self.target and sys.exc_info()[0] is None:
            # The final event is published only after all fixture assertions return.
            self.result=(f,line)

    def __call__(self,f,event,arg):
        code=f.f_code
        if not code.co_filename.startswith(self.root):return None
        if event=='call':
            self.enter(f)
        elif event in ('line','return'):
            s=self.frames[f]
            n=code.co_name
            if s['line']:self.completed(f,n,s['line'])
            if event=='return':
                self.returned(f,n,f.f_lineno,arg)
                if n!=self.target and dis.opname[code.co_code[f.f_lasti]]!='YIELD_VALUE':
                    del self.frames[f]
            else:s['line']=f.f_lineno
        return self

    def finish(self):
        f,line=self.result
        self.stop(f,line,'done',holding=bool(self.agent.holding),ik=self.ik,checks=self.checks,
            peak=self.maxxy,shots=self.shots)
        self.frames.clear()
        del self.result

def compute(kind,direction,emit,source=None):
    fn,args=testcase(kind,direction)
    if source is not None:fn=source
    obs=Watch(fn,direction,emit)
    previous=sys.gettrace()
    try:
        sys.settrace(obs)
        fn(*args)
    finally:sys.settrace(previous)
    obs.finish()

def browser(kind,direction,live):
    from pyodide.ffi import run_sync
    import js
    final=None
    def send(e):
        nonlocal final
        text=json.dumps(e,allow_nan=False,separators=(',',':'))
        if e.get('last'):
            final=text
            return True
        if live:return run_sync(js.ruhlGate(text))
        js.ruhlCollect(text)
        return True
    try:
        compute(kind,direction,send)
    except Stopped:
        return None
    return final
