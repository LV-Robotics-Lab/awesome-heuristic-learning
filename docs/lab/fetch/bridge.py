"""Suspend the pinned Fetch policy on real statements and branch decisions."""
import ast
import json
import sys

import numpy as np


# These values are read immediately after their original assignment. Rows with
# shared trace labels still point to the exact executed line in the source.
ASSIGN = {
    16: '*pos, fingers, limit', 21: 'self.i', 27: '*self.goal', 29: 'self.t, self.i, self.tick',
    63: 'length', 67: '*back',
    90: 'self.length', 91: '*self.dir', 111: 'scale', 131: 'scale', 136: 'turn',
    160: 'scale, turn', 169: '*self.dir, self.power', 174: 'self.power',
    175: '*self.back', 187: 'speed', 189: 'speed',
    205: 'self.length, bias', 219: '*delta', 223: '*self.course', 224: 'self.shot',
    285: '*d', 290: 'self.j', 292: 'self.j', 293: 'self.j, self.sign',
    298: '*target', 311: 'self.i', 313: '*target',
}
TEST = {34, 41, 45, 49, 53, 64, 192, 215, 286, 310, 314}
OUTPUT = {17, 206, 237, 279}
METHODS = {'__call__', 'goto', 'step', 'pick', 'push', 'axis_push', 'slide'}


class Breakpoints(ast.NodeTransformer):
    def __init__(self):
        self.mapped = set()

    def marker(self, node, expr):
        line = node.lineno
        self.mapped.add(line)
        payload = ast.parse('(' + expr + ',)', mode='eval').body
        ast.increment_lineno(payload, line - 1)
        msg = ast.Tuple([ast.Constant(line), payload], ctx=ast.Load())
        return ast.copy_location(ast.Expr(ast.Yield(msg)), node)

    def visit_Call(self, node):
        self.generic_visit(node)
        f = node.func
        method = (isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name)
                  and f.value.id == 'self' and f.attr in METHODS)
        dispatch = (isinstance(f, ast.Call) and isinstance(f.func, ast.Name)
                    and f.func.id == 'getattr' and node.lineno == 30)
        # Delegate into the same originally selected method and resume it in
        # place. This preserves nested call frames during an operation pause.
        return ast.copy_location(ast.YieldFrom(node), node) if method or dispatch else node

    def visit_Assign(self, node):
        self.generic_visit(node)
        if node.lineno in ASSIGN:
            return [node, self.marker(node, ASSIGN[node.lineno])]
        return node

    visit_AugAssign = visit_Assign

    def visit_If(self, node):
        self.generic_visit(node)
        if node.lineno not in TEST:
            return node
        # Evaluate the original condition exactly once, keeping short circuits.
        check = ast.Call(ast.Name('bool', ast.Load()), [node.test], [])
        saved = ast.copy_location(ast.Assign([ast.Name('_accepted', ast.Store())], check), node)
        node.test = ast.copy_location(ast.Name('_accepted', ast.Load()), node)
        return [saved, self.marker(node, '_accepted'), node]

    def visit_Return(self, node):
        self.generic_visit(node)
        if node.lineno not in OUTPUT:
            return node
        saved = ast.copy_location(ast.Assign([ast.Name('_result', ast.Store())], node.value), node)
        node.value = ast.copy_location(ast.Name('_result', ast.Load()), node)
        return [saved, self.marker(node, '*_result'), node]


monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Fetch policy')
visits = []
entries = []
methods = set()


def visit(code, line):
    if line > 0:
        visits.append(line)


def label(code):
    return code.co_qualname if code.co_name == '__call__' else code.co_name


def entered(code, offset):
    # PY_START fires once on entry and does not fire on generator resumption.
    caller = sys._getframe(1)
    names = []
    while caller is not None and caller.f_code in methods:
        names.append(label(caller.f_code))
        caller = caller.f_back
    entries.append(list(reversed(names)))


def prepare(text, compare=False):
    global cls, raw
    raw = None
    if compare:
        original = {}
        exec(compile(text, 'arm.py', 'exec'), original)
        raw = original['Controller']
    tree = ast.parse(text, filename='arm.py')
    changes = Breakpoints()
    for node in tree.body:
        if isinstance(node, ast.ClassDef) and node.name == 'Controller':
            for item in node.body:
                if isinstance(item, ast.FunctionDef) and item.name in METHODS:
                    changes.visit(item)
    if changes.mapped != set(ASSIGN) | TEST | OUTPUT:
        raise RuntimeError('The source has changed')
    ns = {}
    exec(compile(ast.fix_missing_locations(tree), 'arm.py', 'exec'), ns)
    cls = ns['Controller']
    monitor.register_callback(tool, monitor.events.LINE, visit)
    monitor.register_callback(tool, monitor.events.PY_START, entered)
    for name in METHODS:
        fn = getattr(cls, name)
        methods.add(fn.__code__)
        monitor.set_local_events(tool, fn.__code__, monitor.events.LINE | monitor.events.PY_START)


def restart(task, version):
    global actor, reference, top
    actor = cls(task, int(version))
    reference = raw(task, int(version)) if raw is not None else None
    top = None
    visits.clear()
    entries.clear()


def begin(vector, goal):
    global top, expected
    if top is not None:
        raise RuntimeError('Previous action is still suspended')
    values = np.asarray(vector.to_py(), dtype=np.float64)
    target = np.asarray(goal.to_py(), dtype=np.float64)
    obs = dict(observation=values, achieved_goal=values[3:6].copy(), desired_goal=target)
    if reference is not None:
        expected = reference({k: v.copy() for k, v in obs.items()})
    top = actor(obs)


def advance():
    global top
    visits.clear()
    entries.clear()
    names = []
    try:
        line, output = next(top)
        # This is the actual chain of currently suspended Python generators.
        frame = top
        while frame is not None:
            names.append(label(frame.gi_code))
            frame = frame.gi_yieldfrom
    except StopIteration as stop:
        line, output = 0, stop.value
        top = None
        if reference is not None and (
            not np.array_equal(output, expected) or actor.phase != reference.phase
            or actor.i != reference.i or actor.tick != reference.tick or actor.t != reference.t
        ):
            raise RuntimeError('Instrumentation changed a policy decision')
    values = np.asarray(output).reshape(-1).tolist()
    return json.dumps((line, values, actor.phase, names, entries, visits),
                      separators=(',', ':'), allow_nan=False)
