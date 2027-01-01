"""Only trace actual calls from the selected release. No source transforms."""
import ast
import math
import os
import sys
import types
import numpy as np

mon = sys.monitoring
TOOL = mon.PROFILER_ID
E = mon.events
active = False
files = {}
codes = set()
assignments = {}
subscripts = {}
loops = {}


def register(code, primary=False):
    if code in codes:
        return
    codes.add(code)
    files[code] = os.path.basename(code.co_filename)
    events = E.PY_START
    if primary and code.co_name in ('control', '_control'):
        events |= E.LINE | E.PY_RETURN
    mon.set_local_events(TOOL, code, events)
    for child in code.co_consts:
        if isinstance(child, types.CodeType):
            register(child, primary)


def setup(folder, module, env):
    global active
    mon.use_tool_id(TOOL, 'G1 runtime trace')
    active = True
    mon.register_callback(TOOL, E.PY_START, started)
    mon.register_callback(TOOL, E.LINE, line)
    mon.register_callback(TOOL, E.PY_RETURN, returned)
    for mod in [env, env.bike, module, *list(sys.modules.values())]:
        filename = str(getattr(mod, '__file__', ''))
        if not filename.startswith((folder+'/', '/course/thinking_faster/')):
            continue
        for value in list(vars(mod).values()):
            if isinstance(value, types.FunctionType) and value.__code__.co_filename == filename:
                register(value.__code__, mod is module)
            if isinstance(value, type) and value.__module__ == mod.__name__:
                for child in vars(value).values():
                    if isinstance(child, types.FunctionType):
                        register(child.__code__)
    with open(module.__file__) as f:
        tree = ast.parse(f.read())
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store):
            assignments.setdefault(node.lineno, []).append(node.id)
        elif isinstance(node, ast.For):
            loops[node.lineno] = (node.body[0].lineno, node.body[-1].end_lineno)
        elif isinstance(node, ast.Subscript) and isinstance(node.ctx, ast.Store):
            if isinstance(node.value, ast.Name) and isinstance(node.slice, (ast.Name, ast.Constant)):
                idx = node.slice
                key = (idx.id, None) if isinstance(idx, ast.Name) else (None, idx.value)
                subscripts.setdefault(node.lineno, []).append((node.value.id, *key))


def stop():
    global active
    if not active:
        return
    for code in codes:
        mon.set_local_events(TOOL, code, 0)
    codes.clear()
    files.clear()
    assignments.clear()
    loops.clear()
    subscripts.clear()
    for event in (E.PY_START, E.LINE, E.PY_RETURN):
        mon.register_callback(TOOL, event, None)
    mon.free_tool_id(TOOL)
    active = False


def begin():
    global section, calls, rows, pending
    section = 'observe'
    calls, rows, pending = {}, [], {}


def phase(name):
    global section
    section = name


def started(code, offset):
    caller = sys._getframe(1).f_back
    parent = caller.f_code
    if parent in files:
        source = files[parent]
    else:
        source = os.path.basename(parent.co_filename)
    key = (section, source, parent.co_name, caller.f_lineno, files[code], code.co_name, code.co_firstlineno)
    calls[key] = calls.get(key, 0) + 1


def value(x):
    if isinstance(x, bool):
        return str(x)
    if isinstance(x, (int,float,np.number)):
        return format(float(x), '.5g')
    if isinstance(x, str):
        return x[:32]
    if isinstance(x, (list,tuple,dict)):
        return '%s[%d]' % (type(x).__name__, len(x))
    if isinstance(x, np.ndarray):
        return 'array' + str(x.shape)
    return ''


def snapshot(frame, row, next_line=-1):
    n = row[0]
    if n in loops:
        start, end = loops[n]
        if not start <= next_line <= end:
            return
    names, slots = assignments.get(n, ()), subscripts.get(n, ())
    if not names and not slots:
        return
    scope = frame.f_locals
    fields = []
    # Only inspect literal dictionary entries. Never re-evaluate Python expressions.
    for base, var, literal in slots:
        target = scope.get(base)
        idx = scope.get(var) if var else literal
        if type(target) is dict and type(idx) in (int, str) and idx in target:
            fields.append(f'{base}[{idx!r}] = {value(target[idx])}')
    fields.extend(k+' = '+value(scope[k]) for k in names[:4] if k in scope)
    row[1] = '  '.join(fields)


def line(code, n):
    frame = sys._getframe(1)
    k = id(frame)
    if k in pending:
        snapshot(frame, pending[k], n)
    row = [n, '', code.co_name]
    rows.append(row)
    pending[k] = row


def returned(code, offset, out):
    frame = sys._getframe(1)
    if row := pending.pop(id(frame), None):
        snapshot(frame, row)


def finish():
    return {'lines': rows, 'calls': [[*key, n] for key, n in calls.items()]}
