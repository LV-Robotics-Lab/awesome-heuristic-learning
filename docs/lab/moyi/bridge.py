"""Inspect the reviewed policy at its actual CPython calls and yields."""
import json
import sys
from pathlib import Path
from types import CodeType

import numpy as np

module = {'__name__': 'policy'}
path = '/policy.py'
source = compile(Path(path).read_bytes(), path, 'exec')
exec(source, module)
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'PiPER 2985')

events, visited, calls = [], [], []
codes = set()


def enter(code, offset):
    frame = sys._getframe(1)
    names = []
    while frame and frame.f_code in codes:
        if frame.f_code.co_name != 'step':
            names.append(frame.f_code.co_name)
        frame = frame.f_back
    if names:
        calls.append(' › '.join(reversed(names)))


def emit(key, line, value, target=None):
    events.append((key, line, value, calls.copy(), s.phase, int(s.i), len(visited), target))
    calls.clear()


def vector(a):
    return ' '.join('%.3f' % x for x in a)


def line(code, number):
    visited.append(number)
    if number == 16:
        emit('sense', 14, 'mm  ' + vector(s.p[s.i]))
    elif number == 91:
        loc = sys._getframe(1).f_locals
        k = int(loc['k'])
        emit('detect', 91, '#%d · %.2f mm' % (k + 1, loc['d'][k]))
    elif number == 92:
        k = int(sys._getframe(1).f_locals['k'])
        emit('queue', 92, 'k = %d · l = %d' % (k, s.i), k)
    elif number == 44:
        f = sys._getframe(1).f_locals
        arm = f['i']
        u = s.u[0 if isinstance(arm, slice) else arm]
        label = 'L+R' if isinstance(arm, slice) else 'LR'[arm]
        emit('move', 43, '%s · %d / %d · %.4f rad' % (label, f['k'], f['N'], u[0]))
    elif number == 17:
        # A delegation chain can end at a range_iterator with no Python frame.
        # The outermost generator still points to the precise yield-from site.
        gen = s.plan
        while hasattr(gen.gi_yieldfrom, 'gi_frame'):
            gen = gen.gi_yieldfrom
        frame = gen.gi_frame
        if frame is None:
            # Later next(plan, None) calls see an exhausted generator. Line
            # 118 ran once, on the transition to the settling test.
            if 118 in visited:
                emit('done', 118, 'done')
            else:
                emit('idle', 16, 'None')
        elif frame.f_lineno != 44:
            emit('wait', frame.f_lineno, 'L %.1f · R %.1f mm' % tuple(s.u[:, 6] * 1000))


def returned(code, offset, value):
    if code.co_name == 'F':
        emit('solve', 37, vector(value))
    elif code.co_name == 'step':
        emit('pd', 19, 'L %.3f · R %.3f rad' % (value[0], value[7]))


def watch(node):
    for c in node.co_consts:
        if isinstance(c, CodeType):
            if c.co_name not in ('Policy', '__init__'):
                codes.add(c)
                monitor.set_local_events(tool, c, monitor.events.PY_START | monitor.events.PY_RESUME |
                                         monitor.events.PY_RETURN | monitor.events.LINE)
            watch(c)


for name, handler in (('PY_START', enter), ('PY_RESUME', enter),
                      ('PY_RETURN', returned), ('LINE', line)):
    monitor.register_callback(tool, getattr(monitor.events, name), handler)
watch(source)


def reset(scene):
    global s
    s = module['Policy'](*json.loads(scene))
    return json.dumps(s.home.tolist())


def tick(view):
    state = np.frombuffer(view.to_py(), dtype=np.float64)
    state.flags.writeable = False
    edge = 32 + len(s.g) * 3
    events.clear()
    visited.clear()
    calls.clear()
    command = s.step(state[:16], state[16:32], state[32:edge].reshape(-1, 3),
                     state[edge:].reshape(-1, 9))
    frame = s.plan.gi_frame
    return json.dumps((events, visited, command.tolist(), frame.f_lineno if frame else 118), separators=(',', ':'), allow_nan=False)
