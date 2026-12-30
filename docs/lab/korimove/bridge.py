"""Suspend the pinned Python action functions after executed statements.

No precomputed control is passed into this bridge. The separate QA mode
also calls an untouched copy of the source on the same sensor readings.
"""
import ast
import json
import math
import sys

import numpy as np
from js import movement_entry


def _give(n, value):
    yield n, value, path(sys._getframe(1))
    return value


class Pause(ast.NodeTransformer):
    """Retain the source expression. Delegate actual nested action calls."""

    def pause(self, node, expr):
        value = ast.Call(ast.Name('_give', ast.Load()),
                         [ast.Constant(node.lineno), expr], [])
        return ast.copy_location(ast.YieldFrom(value), node)

    def visit_If(self, node):
        self.generic_visit(node)
        node.test = self.pause(node, node.test)
        return node

    def visit_Return(self, node):
        node.value = self.pause(node, node.value)
        return node

    def assigned(self, node, target):
        if isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Attribute):
            if node.value.func.attr == 'action':
                node.value = ast.copy_location(ast.YieldFrom(node.value), node.value)
        # Only names, attributes and tuples of those are assigned by either
        # program. Reading them here performs no additional controller calls.
        value = ast.parse(ast.unparse(target), mode="eval").body
        ast.increment_lineno(value, node.lineno - 1)
        return [node, ast.copy_location(ast.Expr(self.pause(node, value)), node)]

    def visit_Assign(self, node):
        return self.assigned(node, node.targets[0])

    def visit_AugAssign(self, node):
        return self.assigned(node, node.target)


mon = sys.monitoring
tool = mon.PROFILER_ID
mon.use_tool_id(tool, "Locomotion")
observed = set()
helpers = {id(fn): name for name, fn in (
    ('sin', math.sin), ('cos', math.cos), ('np.clip', np.clip), ('np.sin', np.sin),
    ('np.cos', np.cos), ('np.repeat', np.repeat), ('np.linalg.norm', np.linalg.norm),
    ('np.zeros', np.zeros), ('np.atleast_2d', np.atleast_2d),
    ('np.arange', np.arange), ('np.empty', np.empty), ('np.array', np.array),
    ('min', min), ('len', len), ('float', float))}


def path(frame):
    chain = []
    while frame and frame.f_code in observed:
        chain.append(frame.f_code.co_qualname)
        frame = frame.f_back
    return ' › '.join(reversed(chain))


def entry(code, offset):
    movement_entry(path(sys._getframe(1)))


def called(code, offset, fn, arg):
    key = helpers.get(id(fn))
    if key is not None:
        movement_entry(path(sys._getframe(1)) + ' › ' + key)


mon.register_callback(tool, mon.events.PY_START, entry)
mon.register_callback(tool, mon.events.CALL, called)


def prepare(kind, text, verify=False):
    global dog, program, twin, original, current
    dog = kind == 'quad'
    name = "restart.py" if dog else "policy.py"
    # restart.py reads gait.json beside its own file. Its CLI stays inactive.
    filename = "/home/pyodide/" + name
    base = {'__name__': 'published', '__file__': filename}
    twin = base.copy() if verify else None
    if twin is not None:
        exec(compile(text, filename, 'exec'), twin)
    program = dict(base, _give=_give)
    tree = ast.parse(text, filename=filename)
    expected = {54, 88, 182, 210} if dog else {11}
    acts = [n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == 'action']
    if {f.lineno for f in acts} != expected:
        raise RuntimeError("Unexpected action definitions")
    for fn in acts:
        Pause().visit(fn)
    exec(compile(ast.fix_missing_locations(tree), filename, 'exec'), program)
    if dog:
        for name in ('RestartJam', 'Restart', 'Ready', 'Dog'):
            for attr in ('__init__', 'action'):
                observed.add(getattr(program[name], attr).__code__)
        for name in ('read','generate','right'):
            observed.add(program[name].__code__)
    else:
        observed.add(program['action'].__code__)
        original = program['gain'].copy()
    flags = mon.events.PY_START | mon.events.CALL
    for code in observed:
        mon.set_local_events(tool, code, flags)
    current = None


def restart(mode):
    global actor, reference, current
    if current is not None:
        current.close()
    current = reference = None
    if dog:
        actor = program['RestartJam'](mode)
        if twin is not None:
            reference = twin['RestartJam'](mode)
    else:
        # Coefficient removals described by the source's Swimmer guide.
        cut = {'steer':0, 'blind':1, 'pulse':6}[mode]
        for module in (program,twin):
            if module is not None:
                module['gain'][:] = original
                module['gain'][:, :cut] = 0
        return json.dumps(program['gain'].tolist())


def begin(array, t):
    global current, expectation
    if current is not None:
        raise RuntimeError('Previous command did not finish')
    vector = np.asarray(array.to_py(), dtype=np.float64)
    if dog:
        obs = dict(torso_upright=vector[0], imu=vector[1:])
        if twin is not None:
            expectation = reference.action(obs)
        current = actor.action(obs)
    else:
        if twin is not None:
            expectation = twin['action'](vector.copy(), t)
        current = program['action'](vector, t)


def encode(value):
    if isinstance(value, (np.ndarray, np.generic)):
        return value.tolist()
    if isinstance(value, program.get("Dog", ())):
        return type(value).__name__
    raise TypeError(type(value))


def advance():
    global current
    try:
        line, value, owner = next(current)
    except StopIteration as done:
        line, value, owner = 0, done.value, None
        current = None
        if twin is not None:
            if not np.array_equal(value, expectation):
                raise ValueError('Instrumented and original Python disagree')
            if dog and vars(reference.q).keys() != vars(actor.q).keys():
                raise ValueError('Different controller layouts')
            if dog and any(getattr(reference.q,k)!=getattr(actor.q,k)
                           for k in ('mode','wait','ramp','clock','phase','flips')):
                raise ValueError('Different controller phase')
    status = None
    if dog:
        q = actor.q
        status = [q.phase, q.clock, q.wait, q.flips]
    return json.dumps([line,value,status,owner], default=encode, allow_nan=False, separators=(',',':'))
