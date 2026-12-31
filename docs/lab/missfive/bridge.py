"""Suspend the checked program at real operations without running a second policy."""
import ast
import json
import sys
from types import CodeType
import cv2
import numpy as np
import five_host as host
import adapter

# The release's control flow is ordinary, synchronous Python. Only these
# functions or their callees can request physical motion. Keep vision kernels,
# comprehensions, short-circuit expressions and numerical operands untouched.
suspended = {'play', 'go', 'grab', 'park', 'dock', 'base'}
names, rows, visits, sites = {}, {}, [], {}
stream = send = None


def pause(line, tag, value):
    token = ast.Tuple([ast.Constant(line), ast.Constant(tag), value], ast.Load())
    return ast.Yield(token)


def statement(node, tag, value=None):
    label = -1 if tag == 'enter' else node.label
    return ast.copy_location(ast.Expr(pause(label, tag, value or ast.Constant(None))), node)


def sequence(body):
    return [step for node in body for step in instrument(node)]


def instrument(node):
    line = node.lineno
    if isinstance(node, ast.FunctionDef):
        if node.name not in suspended:
            return [node]
        params = ast.Tuple([ast.Name(a.arg, ast.Load()) for a in node.args.args], ast.Load())
        node.body = sequence(node.body)
        if node.name != 'play':
            # Stop inside the called function, with the actual evaluated
            # arguments, while its caller is suspended at yield from.
            node.body.insert(0, statement(node, 'enter', params))
        return [node]
    # One compressed source line may contain both a condition and a branch.
    # Give each statement a distinct stop and exact span in the original.
    end = node.end_col_offset
    if isinstance(node, (ast.If, ast.For)):
        child = node.body[0]
        end = child.col_offset if child.lineno == line else len(source[line-1])
    node.label = len(rows)
    rows[node.label] = [line, [node.col_offset, end]]
    if isinstance(node, ast.Expr):
        sites[line] = node.label
    if isinstance(node, ast.If):
        # The original predicate runs once. Resume with that very object.
        node.test = ast.copy_location(pause(node.label, 'test', node.test), node.test)
        node.body, node.orelse = sequence(node.body), sequence(node.orelse)
        return [node]
    if isinstance(node, ast.For):
        target = ast.Tuple([ast.Name(n.id, ast.Load()) for n in ast.walk(node.target)
                            if isinstance(n, ast.Name)], ast.Load())
        node.body = [statement(node, 'loop', target), *sequence(node.body)]
        node.orelse = sequence(node.orelse)
        return [node]
    if isinstance(node, (ast.Break, ast.Continue, ast.Return)):
        assert not isinstance(node, ast.Return) or node.value is None
        return [statement(node, type(node).__name__.lower()), node]
    if isinstance(node, ast.Expr):
        call = node.value
        if isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute):
            # V3 ranks letters as it sees them. Keep the mutation in place
            # and report the actual size of the shortlist after append().
            assert call.func.attr == 'append' and call.func.value.id == 'choices'
            return [node, statement(node, 'set', ast.Constant(('choices',)))]
        assert isinstance(call, ast.Call) and isinstance(call.func, ast.Name)
        assert call.func.id in suspended | {'move'}
        node.value = ast.copy_location(ast.YieldFrom(call), call)
        return [node]
    assert isinstance(node, (ast.Assign, ast.AugAssign))
    target = node.targets[0] if isinstance(node, ast.Assign) else node.target
    fields = tuple(n.id for n in ast.walk(target) if isinstance(n, ast.Name))
    return [node, statement(node, 'set', ast.Constant(fields))]


def concise(value):
    if isinstance(value, np.ndarray):
        return '×'.join(map(str, value.shape)) + ' ' + str(value.dtype)
    if isinstance(value, (tuple, list)):
        return '[' + str(len(value)) + ']'
    if callable(value):
        return 'λ'
    if isinstance(value, (complex, np.complexfloating)):
        return f'{value.real:.2f}{value.imag:+.2f}i'
    if isinstance(value, (float, np.floating)):
        return f'{value:.5g}'
    return str(value)


def path(frame):
    result = []
    while frame and frame.f_code in names:
        result.append(names[frame.f_code])
        frame = frame.f_back
    return ' › '.join(reversed(result))


def see():
    # Exactly the author's five.worker.ts conversion. No simulator object,
    # layout, task, judge data or camera extrinsics pass to play().
    pixels = host.sense(path(sys._getframe()))
    return np.frombuffer(pixels.to_py(), np.uint8).reshape(768, 1040, 3).copy()


def move(arm, x, y, z, yaw, gap, seconds, roll=0.):
    args = [int(arm), *map(float, (x, y, z, yaw, gap, seconds, roll))]
    if not all(map(np.isfinite, args[1:])):
        # The original isolated._command guard rejects invalid poses before
        # recording a motion. Stop on that call without serializing NaNs.
        yield (None, 'invalid', None)
        return
    yield (None, 'move', args)


# CPython dispatch records only actual Python/C calls and line events.
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Make It Miss')
events = monitor.events
kernels = {id(getattr(cv2, key)): 'cv2.' + key for key in
           ('minAreaRect', 'inRange', 'findNonZero', 'findContours',
            'contourArea', 'cvtColor', 'morphologyEx')}
kernels.update({id(getattr(np, key)): 'np.' + key for key in
                ('angle', 'exp', 'where', 'arcsin', 'radians', 'sign', 'ones')})


def start(code, offset):
    host.enter(path(sys._getframe(1)))


def line_event(code, line):
    visits.append(line)


def call(code, offset, target, arg):
    key = kernels.get(id(target))
    if key:
        host.enter(path(sys._getframe(1)) + ' › ' + key)


def track(code, name, policy=False):
    names[code] = name
    mask = events.PY_START
    if policy:
        mask |= events.LINE | events.CALL
    monitor.set_local_events(tool, code, mask)
    if policy:
        for child in code.co_consts:
            if isinstance(child, CodeType):
                label = 'R' if child.co_name == '<lambda>' and 'exp' in child.co_names else child.co_name
                track(child, label, True)


for key, callback in [(events.PY_START, start), (events.LINE, line_event), (events.CALL, call)]:
    monitor.register_callback(tool, key, callback)


def prepare(policy):
    global program, source
    source = policy.splitlines()
    sites.clear()
    for code in names:
        monitor.set_local_events(tool, code, 0)
    rows.clear()
    names.clear()
    tree = ast.parse(policy, '<controller>')
    for node in tree.body:
        if isinstance(node, ast.FunctionDef):
            assert node.name == 'play'
            instrument(node)
    scope = {}
    exec(compile(ast.fix_missing_locations(tree), '<controller>', 'exec'), scope)
    program = scope['play']
    track(program.__code__, 'play', True)
    track(see.__code__, 'see')
    track(move.__code__, 'move')
    return json.dumps(list(rows.values()))


def begin():
    global stream, send
    if stream is not None:
        stream.close()
    visits.clear()
    stream = program(see, move)
    send = None
    # Register on the bound judge's real methods, after adapter.bind.
    judge = adapter._judge
    for key in ('tick', 'score'):
        track(getattr(judge, key).__code__, type(judge).__module__ + '.Judge.' + key)


def resume():
    global send
    visits.clear()
    try:
        line, tag, data = stream.send(send)
    except StopIteration:
        return ''
    send = data if tag == 'test' else None
    current = stream
    chain = [current.gi_frame]
    while current.gi_yieldfrom is not None:
        current = current.gi_yieldfrom
        chain.append(current.gi_frame)
    frames = [names[f.f_code] for f in chain]
    owner = ' › '.join(frames)
    cmd = None
    if tag in ('move', 'invalid'):
        cmd, line, value = data, sites[chain[-2].f_lineno], ''
    elif tag == 'enter':
        line = sites[chain[-2].f_lineno]
        value = frames[-1] + '(' + ', '.join(map(concise, data)) + ')'
    elif tag == 'set':
        scope = chain[-1].f_locals
        value = ' · '.join(k + '=' + concise(scope[k]) for k in data)
    elif tag == 'loop':
        value = ', '.join(map(concise, data))
    elif tag == 'test':
        value = str(bool(data))
    else:
        value = tag
    assert line in rows, (line, tag, owner)
    parents = [f.f_lineno for f in chain if f.f_code.co_filename == '<controller>']
    return json.dumps([line, tag, value, owner, cmd, visits, parents], ensure_ascii=False, allow_nan=False)
