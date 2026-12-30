"""Pause the Transport policy at executed operations and expose selected measurements."""
import ast
import json
import sys
from types import CodeType
import numpy as np


# Only the VMAS heuristic needs this NumPy implementation of its tensor subset.
# The equations and branches are evaluated from the upstream Python class.
class Tensor(np.ndarray):
    def clone(self):
        return self.copy()

    def norm(self, dim):
        return _tensor(np.sqrt(np.sum(np.square(np.asarray(self)), axis=dim)))

    def sum(self, dim):
        return _tensor(np.sum(np.asarray(self), axis=dim))

    def view(self, *args):
        if all(isinstance(x, int) for x in args):
            return self.reshape(*args)
        return super().view(*args)

    def float(self):
        return self.astype(np.float32, copy=False)


def _tensor(x, device=None):
    return np.asarray(x, dtype=np.float32).view(Tensor)


class Operations:
    Tensor = Tensor
    as_tensor = tensor = staticmethod(_tensor)

    @staticmethod
    def stack(values, dim):
        return _tensor(np.stack([np.asarray(x) for x in values], axis=dim))

    @staticmethod
    def zeros(shape, device=None):
        return _tensor(np.zeros(shape, dtype=np.float32))

    @staticmethod
    def ones(shape, device=None):
        return _tensor(np.ones(shape, dtype=np.float32))

    @staticmethod
    def clamp(value, low, high):
        return _tensor(np.clip(np.asarray(value), low, high))


class BaseHeuristicPolicy:
    def __init__(self, continuous_action):
        self.continuous_actions = continuous_action


# Select one episode only for the UI. Both policies run on all 128 worlds.
HOLD = {
    32: 'delta[_pick]', 34: 'vel[_pick]', 42: 'work[_pick]', 43: 'k[_pick]', 46: 'costs[_pick]',
    49: 'which[_pick]', 50: 'self.slot[_pick] * self.sign[_pick]', 51: 'self.axis[_pick]',
    64: 'target[_pick]', 67: 'wrong[_pick]', 69: 'far[_pick]', 73: 'target[_pick]',
    76: 'target[_pick]', 79: 'target[_pick]', 84: 'push[_pick]',
    86: 'np.where(flip[_pick], target[_pick], target[_pick, :, ::-1]) * self.sign[_pick]',
    89: 'action[_pick]',
}
VMAS = {
    214: 'package_pos[r]', 215: 'goal_pos[r]', 223: 'ball_dist[r]',
    225: 'hit_pos[r]', 288: 'dot_prod[r]', 296: 'target_pos[r]',
    301: 'start_vel[r]', 328: 'u_start[r]', 247: '[deriv, *U[4*_pick]]',
    267: '[deriv, *ans[r].reshape(-1)]', 347: 'control[r]', 218: 'control[r]',
}
DELEGATE = {'get_start_vel', 'get_action', 'dribble', 'hermite'}


class Breakpoints(ast.NodeTransformer):
    def __init__(self, team):
        self.fields = HOLD if team else VMAS
        self.tests = {40} if team else set()
        self.results = {56: '_output[_pick]', 90: '_output[_pick]'} if team else {219: '_output[r]'}
        self.found = set()

    def point(self, node, expression):
        self.found.add(node.lineno)
        value = ast.parse(expression, mode='eval').body
        ast.increment_lineno(value, node.lineno - 1)
        info = ast.Tuple([ast.Constant(node.lineno), value], ctx=ast.Load())
        return ast.copy_location(ast.Expr(ast.Yield(info)), node)

    def visit_Call(self, node):
        self.generic_visit(node)
        f = node.func
        if ((isinstance(f, ast.Name) and f.id == 'turn')
                or (isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name)
                    and f.value.id == 'self' and f.attr in DELEGATE)):
            return ast.copy_location(ast.YieldFrom(node), node)
        return node

    def visit_Assign(self, node):
        self.generic_visit(node)
        if node.lineno in self.fields:
            return [node, self.point(node, self.fields[node.lineno])]
        return node

    visit_AugAssign = visit_Assign

    def visit_Return(self, node):
        self.generic_visit(node)
        if node.lineno not in self.results:
            return node
        store = ast.copy_location(ast.Assign([ast.Name('_output', ast.Store())], node.value), node)
        node.value = ast.copy_location(ast.Name('_output', ast.Load()), node)
        return [store, self.point(node, self.results[node.lineno]), node]

    def visit_If(self, node):
        self.generic_visit(node)
        if node.lineno not in self.tests:
            return node
        store = ast.copy_location(ast.Assign([ast.Name('_take', ast.Store())], node.test), node)
        node.test = ast.copy_location(ast.Name('_take', ast.Load()), node)
        return [store, self.point(node, '_take'), node]


monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Transport')
lines = []
calls = []
methods = set()


def label(code):
    if code.co_name in ('act', 'compute_action'):
        return code.co_qualname
    return code.co_name


def line(code, lineno):
    if lineno > 0:
        lines.append(lineno)


def entered(code, offset):
    frame = sys._getframe(1)
    chain = []
    while frame is not None and frame.f_code in methods:
        chain.append(label(frame.f_code))
        frame = frame.f_back
    calls.append(chain[::-1])


def trace(code):
    methods.add(code)
    monitor.set_local_events(tool, code, monitor.events.PY_START | monitor.events.LINE)
    for inner in code.co_consts:
        if isinstance(inner, CodeType):
            trace(inner)


def build(text, guided):
    filename = 'policy.py' if team else 'transport.py'
    tree = ast.parse(text, filename=filename)
    namespace = {} if team else {'torch': Operations, 'BaseHeuristicPolicy': BaseHeuristicPolicy}
    name = 'Team' if team else 'HeuristicPolicy'
    [target] = [node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == name]
    if not team:
        # Compile only the verified built-in controller class. The simulator
        # runs separately and imports no third-party Python environment code.
        tree.body = [target]
    if guided:
        changes = Breakpoints(team)
        for node in target.body:
            if isinstance(node, ast.FunctionDef) and node.name not in ('__init__', 'nPr'):
                changes.visit(node)
        if changes.found != set(changes.fields) | changes.tests | set(changes.results):
            raise RuntimeError('Different policy source')
    exec(compile(ast.fix_missing_locations(tree), filename, 'exec'), namespace)
    return namespace[name], namespace


def prepare(text, method, compare=False):
    global team, cls, namespace, original
    team = method == 'hold'
    original = build(text, False)[0] if compare else None
    cls, namespace = build(text, True)
    monitor.register_callback(tool, monitor.events.PY_START, entered)
    monitor.register_callback(tool, monitor.events.LINE, line)
    for name, fn in cls.__dict__.items():
        if name != '__init__' and hasattr(fn, '__code__'):
            trace(fn.__code__)


def reset(episode):
    global actor, control, it
    index = int(episode)
    namespace.update(_pick=index, r=slice(4*index, 4*index + 4))
    actor = cls('hold' if team else True)
    control = original('hold' if team else True) if original else None
    it = None
    lines.clear()
    calls.clear()


def begin(values, t):
    global it, expected
    if it is not None:
        raise RuntimeError('The previous decision is still suspended')
    inputs = np.asarray(values.to_py(), dtype=np.float32)
    if team:
        obs = inputs.reshape(128, 4, 11)
        if control:
            expected = control.act(obs.copy(), int(t))
        it = actor.act(obs, int(t))
    else:
        obs = _tensor(inputs.reshape(512, 11))
        if control:
            expected = control.compute_action(obs.copy(), 1.)
        it = actor.compute_action(obs, 1.)


def advance():
    global it, commands
    lines.clear()
    calls.clear()
    stack = []
    try:
        marker, value = next(it)
        frame = it
        while frame is not None:
            stack.append(label(frame.gi_code))
            frame = frame.gi_yieldfrom
        report = np.asarray(value).reshape(-1).tolist()
    except StopIteration as result:
        if control is not None and not np.array_equal(result.value, expected):
            raise RuntimeError('A suspension point changed a command')
        commands = np.asarray(result.value, dtype=np.float32).reshape(-1)
        it = None
        marker = 0
        report = []
    return json.dumps((marker, report, stack, calls, lines), allow_nan=False, separators=(',', ':'))


def finish():
    return commands
