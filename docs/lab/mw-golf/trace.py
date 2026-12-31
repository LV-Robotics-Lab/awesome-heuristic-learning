"""Suspend each original lambda at selected subexpressions in evaluation order.

A resumed yield must return the exact object (including ndarray views, scalar
types and NumPy bool indices). No extra evaluation on the live path.
"""
import ast
import json
import numpy as np


def span(expr):
    assert expr.lineno == expr.end_lineno == 1
    return [expr.lineno, expr.col_offset, expr.end_col_offset]


def watch(name, expr):
    assert name not in positions
    positions[name] = span(expr)
    return ast.copy_location(ast.Yield(ast.Tuple([ast.Constant(name), expr], ast.Load())), expr)


def instrument(tree, task):
    assignment = tree.body[0]
    assert len(tree.body) == 1 and assignment.targets[0].id == 'play'
    assert isinstance(assignment.value, ast.Lambda)
    out = assignment.value.body
    positions['action'] = span(out)
    if task == 'mw-reach':
        diff = out.elts[0].value
        diff.left = watch('goal', diff.left)
        diff.right = watch('hand', diff.right)
        out.elts[0].value = watch('diff', diff)
    elif task in ('mw-pick-place', 'mw-push'):
        move = out.elts[0].value
        diff = move.left.value if task == 'mw-pick-place' else move.left
        start = diff.left.value.slice
        index = start.lower
        index.right.right = watch('carry', index.right.right)
        start.lower = watch('offset', index)
        diff.left = watch('aim', diff.left)
        diff.right = watch('hand', diff.right)
        # For pick-place the walrus assigns t before we report its value.
        move.left = watch('diff', move.left)
        out.elts[0].value = watch('move', move)
        out.elts[-1] = watch('grip', out.elts[-1])
    elif task == 'mw-peg-insert-side':
        move = out.elts[0].value
        choice = move.left
        choices = choice.value.elts
        # A tuple eagerly evaluates both alternatives, then the bool index.
        choices[0] = watch('approach', choices[0])
        choices[1] = watch('insert', choices[1])
        choice.slice = watch('carry', choice.slice)
        move.left = watch('diff', choice)
        out.elts[0].value = watch('move', move)
    elif task == 'mw-drawer-open':
        out.elts[0] = watch('x', out.elts[0])
        out.elts[1].left = watch('height', out.elts[1].left)
        out.elts[1] = watch('y', out.elts[1])
    elif task == 'mw-drawer-close':
        out.left = watch('slice', out.left)
    elif task in ('mw-window-open', 'mw-window-close', 'mw-button-press-topdown', 'mw-door-open'):
        diff = out.left
        diff.left = watch('left', diff.left)
        diff.right = watch('right', diff.right)
        out.left = watch('ratio' if task == 'mw-window-close' else 'diff', diff)
    else:
        raise ValueError(task)


def prepare(text, task, compare):
    global policy, untouched, positions
    assert np.__version__ == '1.26.4'
    positions = {}
    untouched = None
    if compare:
        original = {}
        exec(compile(text, task + '.py', 'exec'), original)
        untouched = original['play']
    tree = ast.parse(text)
    instrument(tree, task)
    scope = {}
    exec(compile(ast.fix_missing_locations(tree), task + '.py', 'exec'), scope)
    policy = scope['play']
    restart()
    return json.dumps(positions)


def restart():
    global live, returned, reference
    live = returned = reference = None


def begin(values):
    global live, returned, reference
    if live is not None:
        raise RuntimeError("Controller is already suspended")
    o = np.asarray(values.to_py(), dtype=np.float64)
    assert o.shape == (39,)
    reference = untouched(o.copy()) if untouched else None
    live, returned = policy(o), None


def advance():
    global live, returned
    try:
        name, returned = live.send(returned)
        data = np.asarray(returned).ravel().tolist()
    except StopIteration as end:
        live, returned = None, None
        if untouched and not np.array_equal(end.value, reference):
            raise RuntimeError('Tracing changed the action')
        name, data = 'action', np.asarray(end.value).ravel().tolist()
    return json.dumps((name, data), allow_nan=False, separators=(',', ':'))
