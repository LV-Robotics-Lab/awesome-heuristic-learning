"""Invoke one original Python policy call at a time. No source rewriting."""
from importlib.util import module_from_spec, spec_from_file_location
import json
import sys
import types

import js

spec = spec_from_file_location("code2jepa", "/contact/code2jepa.py")
policy = module_from_spec(spec)
spec.loader.exec_module(policy)
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, "Code2JEPA")
local = set()
visits = []


def enter(code, offset):
    frame = sys._getframe(1)
    stack = []
    while frame is not None and frame.f_code in local:
        stack.append(frame.f_code.co_name)
        frame = frame.f_back
    if stack:
        js.contact_enter(" › ".join(reversed(stack)))


def visit(code, line):
    visits.append(line)


def trace(code):
    local.add(code)
    mask = monitor.events.PY_START | monitor.events.PY_RESUME | monitor.events.LINE
    monitor.set_local_events(tool, code, mask)
    for sub in code.co_consts:
        if isinstance(sub, types.CodeType):
            trace(sub)


monitor.register_callback(tool, monitor.events.PY_START, enter)
monitor.register_callback(tool, monitor.events.PY_RESUME, enter)
monitor.register_callback(tool, monitor.events.LINE, visit)
for f in (policy.Policy, policy.f, policy.cube, policy.table):
    trace(f.__code__)


def begin(kind):
    global act, state, task
    visits.clear()
    task = kind
    act = policy.Policy(task)
    state = dict(zip(act.__code__.co_freevars, act.__closure__))["state"].cell_contents
    return json.dumps(visits)


def command(raw, step):
    data = json.loads(raw)
    if task == "cube":
        obs = tuple(data)
    else:
        items, lid = data
        obs = [tuple(item) for item in items], lid
    visits.clear()
    hands = act(obs, step)
    # Metadata below is read *after* the call. It cannot feed the policy.
    if task == "cube":
        active = dict(anchor=state)
    else:
        gen = state[0]
        frame = gen.gi_frame
        active = dict(line=frame.f_lineno, item=frame.f_locals.get("i"))
        move = gen.gi_yieldfrom
        if move is not None:
            values = move.gi_frame.f_locals
            for key in ("arm", "n", "j", "watch", "target"):
                active[key] = values[key]
    result = dict(hands=hands, lines=visits, active=active)
    return json.dumps(result, allow_nan=False, separators=(",", ":"))
