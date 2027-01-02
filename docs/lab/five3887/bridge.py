"""Observe the pinned Python generator. All actions come from Policy.step."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from types import CodeType
import numpy as np

payload = Path('/entry.py').read_bytes()
if len(payload) != 3887 or sha256(payload).hexdigest() != '94685afbf249cc46099f91a01718b978d228b1f76cbe4429d1d9ccdabeafbf70':
    raise ValueError('Unexpected controller')
text = payload.decode('ascii')
module = {'__name__': 'policy'}
code = compile(text, '/sim/policy.py', 'exec')
exec(code, module)
mon = sys.monitoring
tool = mon.PROFILER_ID
mon.use_tool_id(tool, 'PiPER 3887')
codes = set()
events, visited, calls = [], [], []
active = False


def emit(key, number, payload):
    events.append((key, number, payload, calls.copy(), s.phase, int(s.i), len(visited)))
    calls.clear()


def path(frame, leaf=None):
    # Policy.step is already the owner in Trial.tick.
    names = [leaf] if leaf else []
    while frame and frame.f_code in codes:
        if frame.f_code.co_name != 'step':
            names.append(frame.f_code.co_qualname.replace('.<locals>.', '.'))
        frame = frame.f_back
    if names:
        calls.append(' › '.join(reversed(names)))


def enter(c, offset):
    if active:
        path(sys._getframe(1))


def call(c, offset, fn, arg):
    if active and fn is np.linalg.norm:
        path(sys._getframe(1), 'numpy.linalg.norm')


def line(c, row):
    global review
    if not active:
        return
    visited.append(row)
    # LINE fires just before execution. Read completed assignments on the
    # following line, and never infer a branch from elapsed simulation time.
    if row == 36:
        i = min(int(s.i), len(s.p)-1)
        emit('sense', 35, (i, s.p[i].tolist()))
    elif row == 44:
        loc = sys._getframe(1).f_locals
        j = loc['j']
        emit('segment', 43, (2 if isinstance(j, slice) else j, loc['N'], loc['f']))
    elif row == 71 and sys._getframe(1).f_locals['tag'] == 'shift':
        loc = sys._getframe(1).f_locals
        emit('shift', 70, (abs(loc['e']), abs(loc['center']-loc['c'])))
    elif row == 84:
        loc = sys._getframe(1).f_locals
        emit('arm', 82, (loc['i'], loc['j'], loc['a']))
    elif row == 100:
        loc = sys._getframe(1).f_locals
        emit('pick', 94 if loc['letters'] else 99, (loc['c'].real, loc['c'].imag, loc['a']))
    elif row in (106, 108) and s.t == 'j':
        emit('drift', 105, (int(s.i), row == 106))
    elif row == 117:
        C = sys._getframe(1).f_locals['C']
        emit('correct', 116, (C.real, C.imag))
    elif row == 125 and c.co_name == 'script':
        review = True
    elif row == 77 and review:
        review = False
        emit('scan', 125, (int(s.i), sys._getframe(1).f_locals['i']))


def yielded(c, offset, value):
    if active and c.co_name == 'glide':
        loc = sys._getframe(1).f_locals
        j = loc['j']
        i = 1 if isinstance(j, slice) else j
        emit('glide', 52, (loc['t'], loc['N'], i, float(s.Y[i, 0]), float(s.V[i, 0])))


def returned(c, offset, value):
    if not active:
        return
    if c.co_name == 'arm':
        emit('solve', 18, value)
    elif c.co_name == 'script':
        emit('done', 127, ())
    elif c.co_name == 'step':
        emit('pd', 40, (float(value[0]), float(value[7])))


def watch(code):
    e = mon.events
    for c in code.co_consts:
        if isinstance(c, CodeType):
            if c.co_name != '__init__':
                codes.add(c)
                bits = e.PY_START | e.PY_RESUME | e.PY_RETURN | e.PY_YIELD | e.LINE
                if c.co_name in ('script', '<genexpr>'):
                    bits |= e.CALL
                mon.set_local_events(tool, c, bits)
            watch(c)


for event, fn in (('PY_START', enter), ('PY_RESUME', enter), ('CALL', call),
                  ('LINE', line), ('PY_YIELD', yielded), ('PY_RETURN', returned)):
    mon.register_callback(tool, getattr(mon.events, event), fn)
watch(code)


def reset(scene):
    global s, qend, vend, pend, review
    name, bases, goals = json.loads(scene)
    review = False
    s = module['Policy'](name, bases, goals)
    n = len(goals)
    qend = 16 + 7*n + int(name == 'rubiks_turn')
    vend = qend + 16 + 6*n + int(name == 'rubiks_turn')
    pend = vend + 3*n
    return json.dumps(s.home.tolist())


def tick(view):
    global active
    obs = np.frombuffer(view.to_py(), dtype='f8')
    obs.flags.writeable = False
    events.clear()
    visited.clear()
    calls.clear()
    active = True
    try:
        ctrl = s.step(obs[:qend], obs[qend:vend], obs[vend:pend].reshape(-1, 3), obs[pend:].reshape(-1, 9))
    finally:
        active = False
    return json.dumps((events, visited, ctrl.tolist()), separators=(',', ':'), allow_nan=False)
