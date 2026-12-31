"""Observer for the original v3 generators. No solver, camera or target access."""
import json
import math
import sys
from types import CodeType, ModuleType
import numpy as np

mon = sys.monitoring
ev = mon.events
tool = mon.PROFILER_ID
mon.use_tool_id(tool, 'PzMNo1-v3')
active = False
trace, stack, seen, watched = [], [], {}, set()


def address(code, ln):
    return (-10000-ln if code.co_filename == 'disturbance.py' else
            -ln if code.co_filename == 'aoi/__init__.py' else ln)


def event(key, frame, values):
    trace.append([key, address(frame.f_code,frame.f_lineno), values,
                  list(stack), len(seen)])
    stack.clear()


def enter(code, offset):
    if not active:
        return
    frame = sys._getframe(1)
    names = []
    while frame and frame.f_code in watched:
        c = frame.f_code
        name = c.co_qualname.replace('.<locals>.', '.')
        if name == 'Policy.<lambda>':
            name = 'Policy.step'
        names.append(name)
        frame = frame.f_back
    stack.append(' › '.join(reversed(names)))


def line(code, number):
    if not active:
        return
    seen[address(code,number)] = None
    if code.co_name == 'measure' and number == 41:
        frame = sys._getframe(1)
        event('pixels',frame,[len(frame.f_locals['z'])])
    elif code.co_name == 'f':
        if (rgb and number == 27) or (not rgb and number == 13):
            frame = sys._getframe(1)
            loc = frame.f_locals
            x, R = loc['x'], loc['R']
            event('target',frame,[int(loc['i']),float(x.real),float(x.imag),
                                 math.atan2(R.imag,R.real),int(loc.get('k',0)) if rgb else 0])
        elif (rgb and number == 36 and 35 in seen or
              not rgb and number == 23 and 22 in seen):
            if any(row[0] == 'segment' for row in trace):
                return
            frame = sys._getframe(1)
            loc = frame.f_locals
            k, j = int(loc['k']), loc['j']
            event('segment',frame,[k,-1 if j is Ellipsis else int(j),int(s.i),s.phase])


def returned(code, offset, result):
    if not active:
        return
    kind = code.co_name
    if kind == 'K':
        f = sys._getframe(1)
        event('ik',f,[int(f.f_locals['k']),[float(v) for v in result]])
    elif kind == 'region':
        c, angle = result
        f = sys._getframe(1)
        event('region',f,[float(c.real),float(c.imag),float(angle),int(f.f_locals['n'])])
    elif kind == 'measure':
        f = sys._getframe(1)
        event('poses',f,[[[float(c.real),float(c.imag),float(a)]
                          for c,a in f.f_locals['poses']],s.g])


def watch(c):
    for child in c.co_consts:
        if not isinstance(child,CodeType):
            continue
        if child.co_name not in ('Policy','RGBPolicy','InitialFramePolicy'):
            watched.add(child)
            mask = ev.PY_START | ev.PY_RESUME | ev.LINE
            if child.co_name in ('K','region','measure'):
                mask |= ev.PY_RETURN
            mon.set_local_events(tool,child,mask)
        watch(child)


for name, handler in [('LINE',line),('PY_START',enter),('PY_RESUME',enter),('PY_RETURN',returned)]:
    mon.register_callback(tool,getattr(ev,name),handler)


def module(name,src,path):
    result = sys.modules[name] = ModuleType(name)
    code = compile(src,path,'exec')
    exec(code,result.__dict__)
    watch(code)
    return result


def install(state,control,init,camera,probes):
    global policies
    state_module = module('v3.sim.policy',state,'policy.py')
    module('v3.sim',init,'v3/sim/__init__.py')
    module('v3.sim.policy_aoi',control,'policy_aoi.py')
    aoi = module('aoi',camera,'aoi/__init__.py')
    # Only the actual InitialFramePolicy class. Keep original source line numbers.
    first = probes.index('class InitialFramePolicy')
    last = probes.index('def trial(')
    obj = {'aoi':aoi,'math':math}
    code = compile('\n'*probes[:first].count('\n')+probes[first:last],'disturbance.py','exec')
    exec(code,obj)
    watch(code)
    policies = {'state':state_module.Policy,'aoi':aoi.RGBPolicy,'first':obj['InitialFramePolicy']}


def reset(data):
    global s, rgb, qend, vend, pend
    task, bases, goals, revision, word = json.loads(data)
    rgb = revision != 'state'
    cls = policies[revision]
    s = cls(task,bases,None,word=word) if rgb else cls(task,bases,goals)
    n = len(s.g)
    qend = 16 + 7*n + int(task == 'rubiks_turn')
    vend = qend + 16 + 6*n + int(task == 'rubiks_turn')
    pend = vend + 3*n
    return json.dumps([s.home.tolist(),s.g])


def tick(view, pixels):
    global active
    obs = np.frombuffer(view.to_py(),dtype='f8')
    obs.flags.writeable = False
    trace.clear()
    stack.clear()
    seen.clear()
    if rgb:
        assert len(obs) == 16
        # RGBPolicy reads the latest image only at a zero countdown.
        image = None if s.wait else np.frombuffer(pixels.to_py(),dtype='u1').reshape(240,400,3)
    active = True
    try:
        if rgb:
            ctrl = s.step(obs,None,None,None,image)
        else:
            ctrl = s.step(obs[:qend],obs[qend:vend],obs[vend:pend].reshape(-1,3),obs[pend:].reshape(-1,9))
    finally:
        active = False
    event('home' if s.phase == 'done' else 'control',s.c.gi_frame,
          [float(ctrl[0]),float(ctrl[7])])
    return json.dumps([trace,list(seen),ctrl.tolist(),s.phase,int(getattr(s,'i',-1)),
                       bool(rgb and s.wait == 0)],allow_nan=False,separators=(',',':'))
