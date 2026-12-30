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
        name = 'arbiter'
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


mon.register_callback(tool, mon.events.LINE, observe_line)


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
