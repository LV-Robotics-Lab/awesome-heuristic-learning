"""Observe actual CPython frames of the unmodified 3,658-byte controller."""
import json
from pathlib import Path
import sys
from types import CodeType

import numpy as np

module = {'__name__': 'policy'}
code = compile(Path('/policy.py').read_bytes(), '/policy.py', 'exec')
exec(code, module)
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'PiPER Heuristics')
codes = set()
visited, calls, events = [], [], []


def enter(c, offset):
    # Follow only entries and generator resumes reported by this interpreter.
    frame = sys._getframe(1)
    stack = []
    while frame and frame.f_code in codes:
        if frame.f_code.co_name != 'step':  # already nested in the JS driver
            stack.append(frame.f_code.co_name)
        frame = frame.f_back
    if stack:
        calls.append(' › '.join(reversed(stack)))


def emit(key, at, payload, segment=0):
    events.append((key, at, payload, calls.copy(), s.phase, s.i, len(visited), segment))
    calls.clear()


def line(c, number):
    global pending, sweep
    if number == 35:  # p and R have both been installed
        emit('observe', 34, s.p[s.i].tolist())
    elif number == 41:
        # next() has returned. Inspect the real delegation chain while suspended.
        # go() delegates its hold to a list iterator, which has no Python frame.
        run = s.plan.gi_frame
        if run is None:
            if 109 not in visited:
                emit('rest', 40, s.ref[:, 6].tolist(), 109)
        else:
            frame = s.plan.gi_yieldfrom.gi_frame
            target = sys._getframe(1).f_locals['t']
            if frame.f_lineno == 50:
                loc = frame.f_locals
                arm = loc['arm']
                index = -1 if isinstance(arm, slice) else arm
                emit('move', 50, (index, loc['k'], loc['n'], float(target[max(0, index), 0])), run.f_lineno)
            elif frame.f_lineno == 52:
                emit('wait', 52, target[:, 6].tolist(), run.f_lineno)
            else:
                raise RuntimeError('Unknown suspension point')
    elif c.co_name == 'run':
        # A LINE event fires before its statement. Inspect the successor to
        # distinguish an actual continue from a pickup, without predicting it.
        if pending is not None and number in (70, 73, 109):
            i, delta = pending
            emit('row', 72, (i, delta, number == 73, sweep))
            pending = None
        if number == 72 and s.letters:
            loc = sys._getframe(1).f_locals
            i = loc['i']
            if i == 0:
                sweep += 1
            pending = i, float(s.p[i, 1] - loc['y'])
        elif number in (88, 89) and 87 in visited:
            loc = sys._getframe(1).f_locals
            i = loc['i']
            delta = abs(loc['start'] - complex(*s.p[i, :2]))
            emit('hover', 87, (i, delta, number == 88))
        elif number == 104:
            loc = sys._getframe(1).f_locals
            correction = loc['aim'] - loc['goal']
            emit('slip', 103, (correction.real, correction.imag))
    visited.append(number)


def returned(c, offset, value):
    if c.co_name == 'ik':
        emit('solve', sys._getframe(1).f_lineno, value)
    elif c.co_name == 'pair':
        emit('pair', 61, (value[0][6], value[1][5]))
    elif c.co_name == 'run':
        emit('done', 109, s.phase, 109)
    elif c.co_name == 'step':
        emit('pd', 41, (float(value[0]), float(value[7])))


def watch(node):
    events = monitor.events
    mask = events.PY_START | events.PY_RESUME | events.PY_RETURN | events.LINE
    for c in node.co_consts:
        if isinstance(c, CodeType):
            if c.co_name not in ('Policy', '__init__'):
                codes.add(c)
                monitor.set_local_events(tool, c, mask)
            watch(c)


for name, handler in (('PY_START', enter), ('PY_RESUME', enter),
                      ('PY_RETURN', returned), ('LINE', line)):
    monitor.register_callback(tool, getattr(monitor.events, name), handler)
watch(code)


def reset(scene):
    global s, pending, sweep, qend, vend, pend
    name, bases, goals = json.loads(scene)
    s = module['Policy'](name, bases, goals)
    n = len(goals)
    qend = 16 + 7*n + int(s.cube)
    vend = qend + 16 + 6*n + int(s.cube)
    pend = vend + 3*n
    pending, sweep = None, 0
    return json.dumps(s.home)


def tick(view):
    # Match the read-only qpos, qvel, xpos, xmat views in sim/eval.py.
    inputs = np.frombuffer(view.to_py(), dtype=np.float64)
    inputs.flags.writeable = False
    events.clear()
    visited.clear()
    calls.clear()
    command = s.step(inputs[:qend], inputs[qend:vend],
                     inputs[vend:pend].reshape(-1, 3), inputs[pend:].reshape(-1, 9))
    return json.dumps((events, visited, command.tolist()), separators=(',', ':'), allow_nan=False)
