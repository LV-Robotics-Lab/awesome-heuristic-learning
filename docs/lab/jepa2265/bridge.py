"""Run the two reviewed plaintext policies, suspending at their own yields."""
import json
import sys
from pathlib import Path
from random import Random
from types import CodeType

import js
import numpy as np

namespace = {'__name__': 'program'}
path = '/program.py'
# Only a checked plaintext program can be installed at this path.
code = compile(Path(path).read_text(), path, 'exec')
exec(code, namespace)
calls = {}
lines = []
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'PiPER policy')


def enter(code, offset):
    frame = sys._getframe(1)
    names = []
    while frame and frame.f_code in calls:
        names.append(calls[frame.f_code])
        frame = frame.f_back
    if names:
        js.jepa_enter(' › '.join(reversed(names)))


def line(code, number):
    lines.append(number)


def follow(node):
    for child in node.co_consts:
        if isinstance(child, CodeType):
            name = child.co_name
            if name.startswith('<'):
                name = name[1:-1] + '@' + str(child.co_firstlineno)
            calls[child] = name
            monitor.set_local_events(tool, child, monitor.events.PY_START | monitor.events.PY_RESUME | monitor.events.LINE)
            follow(child)


monitor.register_callback(tool, monitor.events.PY_START, enter)
monitor.register_callback(tool, monitor.events.PY_RESUME, enter)
monitor.register_callback(tool, monitor.events.LINE, line)
follow(code)
program = reply = None


def reset(seed_text, state):
    global program, reply, cast, noise, disturbance
    if program is not None:
        program.close()
    seed = int(seed_text)
    cast = Random(seed ^ 0xCAB1E)
    noise = np.random.default_rng(seed)
    if state:
        v, vec, tail = json.loads(state)
        disturbance = Random()
        disturbance.setstate((v, tuple(vec), tail))
    lines.clear()
    reply = None
    program = namespace['policy']()


def random_shift(a, b):
    return disturbance.uniform(a, b)


def lighting():
    ambient = [cast.uniform(.45, .58) for _ in range(3)]
    return json.dumps(ambient + [cast.uniform(.34, .41)])


def expose(frame):
    global reply
    raw = np.asarray(frame.to_py(), dtype=np.uint8).reshape(240, 320, 3)
    delta = noise.integers(-1, 2, raw.shape, dtype=np.int16)
    reply = np.clip(raw + delta, 0, 255).astype(np.uint8)
    return reply


def resume():
    global reply
    lines.clear()
    try:
        output = program.send(reply)
    except StopIteration:
        return json.dumps(['stop', None, lines, None])
    reply = None
    current = program
    while hasattr(current.gi_yieldfrom, 'gi_frame'):
        current = current.gi_yieldfrom
    number = current.gi_frame.f_lineno
    if type(output) is int and output in (0, 1, 2):
        kind, value = 'request', output
    else:
        if output.shape != (14,) or not np.isfinite(output).all():
            raise ValueError('Expected 14 finite actuator targets')
        kind, value = 'action', output.tolist()
    return json.dumps([kind, value, lines, number], separators=(',', ':'), allow_nan=False)
