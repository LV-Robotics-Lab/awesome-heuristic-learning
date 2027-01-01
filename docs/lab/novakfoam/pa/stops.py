"""Run the unedited simulation with optional stops on the executed path."""
import gc
import json
import sys
import inspect
from types import CodeType
from pathlib import Path

import js
from pyodide.ffi import run_sync

ROOT = '/novakpa/'
sys.path.insert(0, ROOT)
import cv2
import numpy as np
import foam_host as host
import mujoco as mj
import layouts
from types import SimpleNamespace
sys.modules["media"] = SimpleNamespace(Video=None)
import policy
import sim_world
import sim_env

def packet(o):
    return json.dumps(o, default=lambda x:x.tolist(), allow_nan=False, separators=(',',':'))

def simulate(scene):
    mj.settings = cfg = json.loads(scene)
    try:
        return packet(sim_env.run_episode(cfg['seed']))
    finally:
        mj.body = None
        gc.collect()

M = sys.monitoring
START, END, LINE = M.events.PY_START, M.events.PY_RETURN, M.events.LINE


def path(frame):
    names = []
    while frame:
        c = frame.f_code
        if c.co_filename.startswith(ROOT):
            names.append(c.co_qualname.rsplit('.<locals>.', 1)[-1])
        frame = frame.f_back
    return ' › '.join(names[::-1])


class Cancelled(BaseException):
    pass


class Trace:
    def __init__(self, live):
        self.id = next(i for i in range(5, -1, -1) if M.get_tool(i) is None)
        self.live = live
        self.seq = self.move = self.frame = 0
        self.starting_stage = False
        self.calls, self.codes = {}, {}
        self.final = None
        self.mode = 'before'
        self.matches = {}
        self.restore_pending = False
        self.run, self.step = sim_env.run_episode.__code__, mj.mj_step.__code__
        self.fit, self.detect = policy.fit.__code__, policy.detect_letters.__code__
        self.next, self.observe = policy.Session.next_move.__code__, policy.Session.observe.__code__

    def install(self):
        def add(code):
            if not code.co_filename.startswith(ROOT) or code.co_name.startswith('<'):
                return
            mask = START
            if code in (self.run, self.step, self.next, self.observe, self.fit, self.detect) or \
                    code.co_name in ('score', 'build', 'top', 'trim_pitch', 'relieve', 'settled'):
                mask |= END
            if code in (self.run, self.detect) or code.co_name == 'move':
                mask |= LINE
            self.codes[code] = mask
            for inner in code.co_consts:
                if isinstance(inner, CodeType):
                    add(inner)

        for mod in (sim_env, sim_world, policy, layouts, mj):
            for item in vars(mod).values():
                if getattr(item, '__module__', None) != mod.__name__:
                    continue
                if inspect.isfunction(item):
                    add(item.__code__)
                elif inspect.isclass(item):
                    for name, fn in vars(item).items():
                        if isinstance(fn, (staticmethod, classmethod)):
                            fn = fn.__func__
                        if inspect.isfunction(fn):
                            add(fn.__code__)
        M.use_tool_id(self.id, 'SO-101 P+A')
        for kind, callback in ((START, self.enter), (END, self.leave), (LINE, self.line)):
            M.register_callback(self.id, kind, callback)
        for code, mask in self.codes.items():
            M.set_local_events(self.id, code, mask)

    def remove(self):
        for code in self.codes:
            M.set_local_events(self.id, code, 0)
        for kind in (START, END, LINE):
            M.register_callback(self.id, kind, None)
        M.free_tool_id(self.id)

    def stop(self, f, line, kind, *, tick=None, block=True, **kwargs):
        # Map to the expression just evaluated. A line event precedes its
        # statement. For a completed call we show its return site or caller.
        t = max(0, (mj.body.steps - 200) // 10) if mj.body else 0
        event = dict(time=mj.body.time if mj.body else 0., kind=kind, idx=self.seq, raw=line, file=f.f_code.co_filename[len(ROOT):],
                     tick=t, cycle=str(t if tick is None else tick), owner=path(f),
                     move=self.move, mode=self.mode, frame=self.frame,
                     calls=[dict(path=p, n=n) for p, n in self.calls.items()],
                     yieldFrame=block, **kwargs)
        self.calls.clear()
        self.seq += 1
        if kind == 'done':
            self.final = packet(dict(event, last=True))
        elif self.live:
            if not run_sync(js.foamGate(packet(event))):
                raise Cancelled()
        else:
            js.foamCollect(packet(event))

    def enter(self, code, offset):
        f = sys._getframe(1)
        if code.co_name == 'move':
            self.starting_stage = True
        elif code is self.fit:
            self.matches.clear()
        elif code is self.step and f.f_back.f_lineno == 110:
            p = f.f_back
            self.stop(p,109,'command',tick=1+(mj.body.steps-200)//10,
                      ctrl=mj.body.ctrl, request=p.f_locals['command'],block=False)
        name = path(f)
        self.calls[name] = self.calls.get(name,0)+1

    def leave(self, code, offset, result):
        f = sys._getframe(1)
        a, caller = f.f_locals, f.f_back
        if code is self.step:
            count = a['nstep']
            if count == 200:
                self.stop(caller,caller.f_lineno,'start',substeps=count)
            elif count == 50:
                i = caller.f_locals['i'] + 1
                self.stop(caller,caller.f_lineno,'rest',hold=i,substeps=count,block=i%4==0)
            else:
                s = caller.f_locals
                i = s['i']
                self.stop(caller,caller.f_lineno,'motion',stage=s['name'],substeps=count,
                          index=i,hold=i>s['steps'],load=float(mj.body.actuator_force[5]),
                          block=i%3==0 or i==s['steps']+s['hold'])
        elif code.co_name == 'build':
            d = a['dr']
            self.stop(f,f.f_lineno,'model',mat=a['z'],friction=d['mu'],
                      bias=d['bias'],camera=d['cam'],grip=result.actuator_forcerange[5])
        elif code.co_name == 'top':
            self.frame += 1
            self.mode = {117:'before',160:'after',167:'rest',172:'verify'}[caller.f_back.f_lineno]
            self.screen = np.zeros((330,490),np.uint8)
            preview = cv2.resize(result,(384,216),interpolation=cv2.INTER_AREA)
            host.overlay(cv2.cvtColor(preview,cv2.COLOR_BGR2RGB))
            self.stop(f,f.f_lineno,'exposure',size=result.shape)
        elif code.co_name == 'score' and code.co_qualname.startswith('fit.'):
            self.matches[result] = a['mat']
        elif code is self.fit and result is not None:
            iou,yaw,scale,u,v = result
            obs = a['pad'][v+32:v+176,u+32:u+176]
            host.overlay(np.packbits(np.stack((obs,self.matches[result]))))
            self.stop(f,f.f_lineno,'fit',letter=a['label'],overlap=iou,yaw=yaw,width=144,
                      pos=[360-v,245-u],scale=scale)
            self.matches.clear()
        elif code is self.detect:
            self.stop(f,f.f_lineno,'letters',found=result)
        elif code is self.next:
            self.mode = 'before'
            if result:
                self.move = caller.f_locals['i']
            plan = {k:v for k,v in vars(result).items() if k!='steps'} if result else None
            self.stop(caller,caller.f_lineno,'plan',plan=plan,branch=f.f_lineno,
                      tried=a['self'].tried_picks)
        elif code.co_name == 'trim_pitch':
            self.stop(caller,caller.f_lineno,'trim',adjust=a['adjust'],encoder=a['observed'])
        elif code.co_name == 'relieve':
            self.stop(caller,caller.f_lineno,'relieve',excess=a['excess'],relief=result)
        elif code is self.observe:
            k,session = a['k'],a['self']
            self.stop(caller,caller.f_lineno,'update',letter=k,held=a['held'],
                      missed=a.get('failed',True),shift=a.get('moved'),turned=a.get('turned'),
                      tries=len(session.tried_picks[k]),streak=session.no_progress,
                      bias=session.bias[k],corrected='residual' in a)
        elif code.co_name == 'settled':
            key = {176:'visual',177:'truth'}[caller.f_lineno]
            self.stop(caller,caller.f_lineno,key,score=result)
        elif code is self.run:
            self.stop(f,181,'done',result=result)

    def line(self, code, line):
        if code is self.detect and line == 115:
            f = sys._getframe(1)
            a = f.f_locals
            self.screen[a['m']>0] = 3 if a['k']=='P' else 2
            host.overlay(self.screen)
            self.stop(f,114,'colors',letter=a['k'],count=a['n']-1,pixelsKept=int(a['m'].sum()))
        elif code.co_name == 'move' and line == 100 and self.starting_stage:
            self.starting_stage = False
            f = sys._getframe(1)
            a = f.f_locals
            self.stop(f,99,'stage',stage=a['name'],target=a['q'],steps=a['steps'],hold=a['hold'])
        elif code is self.run and line in (125,133,154,155,156,180):
            f = sys._getframe(1)
            a = f.f_locals
            if line==125:
                self.stop(f,124,'targets',targets=list(a['steps']),z=a['plan'].pick[2])
            elif line==133 and a['fault'] and a['stage']=='grip_close':
                self.stop(f,132,'fault',limit=a['m'].actuator_forcerange[5])
            elif line==154:
                self.stop(f,153,'contact',held=a['held'],ticks=a['tk'],load=a['load'],where=a['stage'])
            elif line==155:
                self.restore_pending = True
            elif line==156 and self.restore_pending:
                self.restore_pending = False
                self.stop(f,155,'restore',limit=a['m'].actuator_forcerange[5])
            elif line==180:
                self.stop(f,179,'verify',vision=a['vis'],physical=a['gt'],upright=a['flat'],passed=a['ok'])


def run(scene,live):
    trace = Trace(live)
    trace.install()
    try:
        simulate(scene)
        return trace.final
    except Cancelled:
        return None
    finally:
        trace.remove()
        mj.body=None
        gc.collect()
