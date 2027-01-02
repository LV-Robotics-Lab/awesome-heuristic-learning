"""Watch V3 and the frozen, same-line patches. Run no diagnosis or training."""
import sys
import json
from types import CodeType
import numpy as np

monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'TinyHL')
active = False
events, lines, paths, watched = [], [], [], set()


def emit(key, line, values):
    events.append([key, line, values, paths.copy(), len(lines)])
    paths.clear()


def entered(c, offset):
    if not active:
        return
    frame = sys._getframe(1)
    names = []
    while frame and frame.f_code in watched:
        code = frame.f_code
        if code.co_firstlineno != 5:
            names.append('U' if code.co_firstlineno == 20 else code.co_qualname.replace('.<locals>.', '.'))
        frame = frame.f_back
    if names:
        paths.append(' › '.join(reversed(names)))


def line(c, row):
    if not active:
        return
    lines.append(row)
    if c.co_name != 'f':
        return
    if row == 17:
        loc = sys._getframe(1).f_locals
        x = loc['x']
        emit('target',16,[int(loc['i']),float(x.real),float(x.imag),float(loc['R'].real)])
    elif row == 26 and earbud:
        loc = sys._getframe(1).f_locals
        if loc['k'] in (4,5):
            X = loc['X']
            emit('adjust',20+loc['k'],[int(loc['k']),float(loc['t']),float(X.real),float(X.imag)])
    elif row == 32 and lines[-2:] == [31,32]:
        loc = sys._getframe(1).f_locals
        j = loc['j']
        emit('segment',31,[int(loc['k']),-1 if j is Ellipsis else int(j),int(s.i),
                            len(loc['r']),*loc['F'].tolist(),s.phase])


def returned(c, offset, value):
    if not active:
        return
    if c.co_name == 'K':
        emit('ik',14,[int(sys._getframe(1).f_locals['k']),[float(y) for y in value]])
    if c.co_firstlineno == 20:
        emit('changed',20,[int(s.i),bool(value)])


def watch(c):
    for obj in c.co_consts:
        if type(obj) is CodeType:
            watched.add(obj)
            e = monitor.events
            monitor.set_local_events(tool,obj,e.PY_START|e.PY_RESUME|e.PY_RETURN|e.LINE)
            watch(obj)


for kind, callback in [('PY_START',entered),('PY_RESUME',entered),('PY_RETURN',returned),('LINE',line)]:
    monitor.register_callback(tool,getattr(monitor.events,kind),callback)


def install(text):
    global cls
    ns = {}
    code = compile(text,'controller.py','exec')
    exec(code,ns)
    watch(code)
    cls = ns['Policy']


def reset(data):
    global earbud, s, qend, vend, pend
    task, bases, goals, fault = json.loads(data)
    s = cls(task,bases,goals)
    earbud = task == 'airpods_insert'
    n = len(goals)
    qend = 16 if fault else 16 + 7*n + int(task == 'rubiks_turn')
    vend = qend + (16 if fault else 16 + 6*n + int(task == 'rubiks_turn'))
    pend = vend + 3*n
    return json.dumps(s.home.tolist())


def tick(view):
    global active
    obs = np.frombuffer(view.to_py(),dtype='f8')
    obs.flags.writeable = False
    events.clear()
    paths.clear()
    lines.clear()
    active = True
    try:
        ctrl = s.step(obs[:qend],obs[qend:vend],obs[vend:pend].reshape(-1,3),obs[pend:].reshape(-1,9))
    finally:
        active = False
    phase = s.phase
    item = int(getattr(s,'i',-1))
    frame = s.c.gi_frame
    # A single-line loop can resume and suspend again without a LINE event.
    # Record the actual yield location from the generator's suspended frame.
    if lines[-1:] != [frame.f_lineno]:
        lines.append(frame.f_lineno)
    emit('home' if phase == 'done' else 'control',frame.f_lineno,
         [float(ctrl[0]),float(ctrl[7]),int(frame.f_locals.get('k',-1))])
    return json.dumps([events,lines,ctrl.tolist(),phase,item],allow_nan=False,separators=(',',':'))
