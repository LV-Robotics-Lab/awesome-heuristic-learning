"""Site instrumentation. PyBot itself runs unchanged from the import archive."""
import json
import random
import sys
import js
from pyodide.ffi import run_sync
import bot.runtime as runtime

mon = sys.monitoring
tool = mon.PROFILER_ID
mon.use_tool_id(tool, 'PyBot source viewer')
memory = {}
can_pause = False


def observe_line(code, line):
    # This event fires immediately before an actual line of runtime.turn.
    values = sys._getframe(1).f_locals
    if line in (86, 87, 88):
        name = values['observe'].__module__.rsplit('.', 1)[-1]
    elif line in (109, 110, 111):
        name = values['after'].__module__.rsplit('.', 1)[-1]
    elif line == 100:
        name = '_choose'
    elif 91 <= line <= 98:
        name = values['name']
    else:
        name = values.get('module') or ''
    candidates = values.get('candidates', ())
    if line == 98:
        js.proposal(json.dumps(candidates[-1]))
    gate = js.execution(line, name, len(candidates), values.get('index', -1))
    if can_pause and gate is not None:
        run_sync(gate)


# Mark actual Python frame entries. A selected handler can raise or
# decline, and _choose can return without ever invoking the arbiter.
hooks = {fn.__code__: name + "." + fn.__name__
         for _, _, fn in runtime._OBSERVERS + runtime._HANDLERS + runtime._AFTER
         for name in [fn.__module__.rsplit('.', 1)[-1]] if hasattr(fn, '__code__')}
hooks.update({runtime._copy.__code__: '_copy', runtime._choose.__code__: '_choose'})
if hasattr(runtime._ARBITER, '__code__'):
    hooks[runtime._ARBITER.__code__] = runtime._ARBITER.__module__.rsplit('.', 1)[-1] + '.choose'


def entered(code, offset):
    frame = sys._getframe(1)
    stack = []
    while frame and frame.f_code in hooks:
        stack.append(hooks[frame.f_code])
        frame = frame.f_back
    if frame and frame.f_code is runtime.turn.__code__:
        js.entered(' › '.join(['turn', *reversed(stack)]))


mon.register_callback(tool, mon.events.LINE, observe_line)
mon.register_callback(tool, mon.events.PY_START, entered)
for monitored in hooks:
    mon.set_local_events(tool, monitored, mon.events.PY_START)


def reset_session():
    memory.clear()
    random.seed(42)


def respond(text, stepping):
    global can_pause
    can_pause = stepping
    mon.set_local_events(tool, runtime.turn.__code__, mon.events.LINE)
    try:
        result = runtime.turn(text, memory)
    finally:
        mon.set_local_events(tool, runtime.turn.__code__, 0)
    return json.dumps(result, ensure_ascii=False)


reset_session()
json.dumps([len(runtime._MODULES), len(runtime._OBSERVERS), len(runtime._HANDLERS), len(runtime._AFTER)])
