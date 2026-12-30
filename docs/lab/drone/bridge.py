"""Instrument the pinned Pilot class. Only the small dependency surface is adapted."""
import ast
from bisect import bisect_right
import json
from math import atan2, hypot
import sys
from types import SimpleNamespace
import numpy as np


class Controller:
    def __init__(self, obs, info, config):
        pass


class Polynomial:
    def __init__(self, knots, coeff):
        self.knots, self.coeff = knots, coeff

    def derivative(self):
        return Polynomial(self.knots, tuple(i * v for i, v in enumerate(self.coeff) if i))

    def __call__(self, t):
        i = max(0, min(bisect_right(self.knots, t) - 1, len(self.knots) - 2))
        local = t - self.knots[i]
        value = self.coeff[0][i].copy()
        scale = local
        for term in self.coeff[1:]:
            value += term[i] * scale
            scale *= local
        return value


class CubicSpline(Polynomial):
    """Clamped end slopes and continuous first and second derivatives."""

    def __init__(self, knots, path, bc_type):
        if bc_type != 'clamped':
            raise ValueError('Expected zero endpoint slopes')
        x = knots.tolist()
        h = np.diff(knots)[:, None]
        y = np.asarray(path, dtype=np.float64)
        slope = np.diff(y, axis=0) / h
        v = np.zeros_like(y)
        upper = np.zeros_like(h)
        for i in range(1, len(x) - 1):
            left, right = h[i-1], h[i]
            inv = 1 / (2*(left + right) - right*upper[i-1])
            upper[i] = left * inv
            v[i] = (3 * (right*slope[i-1] + left*slope[i]) - right*v[i-1]) * inv
        for i in range(len(x) - 2, 0, -1):
            v[i] -= upper[i] * v[i+1]
        second = (v[:-1] + v[1:] - 2*slope) / h
        super().__init__(x, (y[:-1], v[:-1], (slope - v[:-1]) / h - second, second / h))


class Rotation:
    @classmethod
    def from_quat(cls, q):
        r = cls()
        r.q = q.tolist()
        return r

    def as_matrix(self):
        x, y, z, w = self.q
        a = 2 / (x*x + y*y + z*z + w*w)
        return np.array([[1-a*(y*y+z*z), a*(x*y-w*z), a*(x*z+w*y)],
                         [a*(x*y+w*z), 1-a*(x*x+z*z), a*(y*z-w*x)],
                         [a*(x*z-w*y), a*(y*z+w*x), 1-a*(x*x+y*y)]])


def load_params(dynamics, drone):
    if (dynamics, drone) != ('first_principles', 'cf21B_500'):
        raise ValueError('Different vehicle')
    return {'mass': mass}


# Yield observations only after the corresponding statement actually runs.
# Resuming a delegated route() preserves both frames of compute_control().
POINTS = {
    87: '[t, *p]', 104: '[*offset]', 113: '[peak]', 125: '[depth]', 138: '[peak]',
    147: '[peak]', 162: '[peak]', 170: '[gate, *shift]', 176: '[gate, u, *p]',
    180: '[t]', 182: 'p', 184: 'a', 188: 'error', 193: '[measured, self.bias]', 200: 'f',
    203: '[roll, pitch, thrust]',
}


class Breaks(ast.NodeTransformer):
    def __init__(self):
        self.found = set()

    def stop(self, node, text):
        i = node.lineno
        self.found.add(i)
        value = ast.parse(text, mode='eval').body
        ast.increment_lineno(value, i - 1)
        point = ast.Tuple([ast.Constant(i), value], ctx=ast.Load())
        return ast.copy_location(ast.Expr(ast.Yield(point)), node)

    def visit_Call(self, node):
        self.generic_visit(node)
        f = node.func
        if isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name) and f.value.id == 'self' and f.attr == 'route':
            return ast.copy_location(ast.YieldFrom(node), node)
        return node

    def visit_Assign(self, node):
        self.generic_visit(node)
        if node.lineno in POINTS:
            return [node, self.stop(node, POINTS[node.lineno])]
        return node

    visit_AugAssign = visit_Assign

    def visit_Return(self, node):
        if node.lineno not in (177, 205):
            return node
        result = ast.copy_location(ast.Assign([ast.Name('_result', ast.Store())], node.value), node)
        end = ast.copy_location(ast.Return(ast.Name('_result', ast.Load())), node)
        return [result, self.stop(node, '_result[0]' if node.lineno == 177 else '_result'), end]


monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Racing')
methods = set()
lines, calls = [], []


def line(code, lineno):
    if lineno > 0:
        lines.append(lineno)


def entered(code, offset):
    frame = sys._getframe(1)
    chain = []
    while frame is not None and frame.f_code in methods:
        chain.append(frame.f_code.co_qualname)
        frame = frame.f_back
    calls.append(chain[::-1])


def build(text, guided):
    tree = ast.parse(text, filename='racer.py')
    [pilot] = [n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'Pilot']
    tree.body = [pilot]
    if guided:
        changes = Breaks()
        changes.visit(pilot)
        if changes.found != set(POINTS) | {177, 205}:
            raise ValueError('Different pilot')
    namespace = dict(np=np, atan2=atan2, hypot=hypot, CubicSpline=CubicSpline,
                     Rotation=Rotation, load_params=load_params, Controller=Controller)
    exec(compile(ast.fix_missing_locations(tree), 'racer.py', 'exec'), namespace)
    return namespace['Pilot']


def prepare(text, nominal_mass, compare):
    global cls, original, mass
    mass = float(nominal_mass)
    original = build(text, False) if compare else None
    cls = build(text, True)
    monitor.register_callback(tool, monitor.events.PY_START, entered)
    monitor.register_callback(tool, monitor.events.LINE, line)
    for fn in cls.__dict__.values():
        if hasattr(fn, '__code__'):
            methods.add(fn.__code__)
            monitor.set_local_events(tool, fn.__code__, monitor.events.PY_START | monitor.events.LINE)


def observe(values):
    v = np.asarray(values.to_py(), dtype=np.float32)
    return dict(pos=v[:3], vel=v[3:6], quat=v[6:10], gates_pos=v[10:22].reshape(4, 3),
                obstacles_pos=v[22:34].reshape(4, 3), gates_visited=v[34:38].astype(bool),
                obstacles_visited=v[38:42].astype(bool), gate_sequence=v[42:47].astype(np.int32))


def reset(values, tracking):
    global pilot, control, it
    lines.clear()
    calls.clear()
    config = SimpleNamespace(env=SimpleNamespace(freq=50),
                             sim=SimpleNamespace(dynamics='first_principles', drone='cf21B_500'))
    obs = observe(values)
    pilot = cls(obs, {}, config)
    pilot.track = bool(tracking)
    control = original(obs, {}, config) if original else None
    if control:
        control.track = bool(tracking)
    it = None
    return json.dumps((pilot.knots[-1], len(pilot.knots), calls, lines))


def begin(values):
    global it, expected
    if it is not None:
        raise RuntimeError('The previous decision is still suspended')
    obs = observe(values)
    if control:
        expected = control.compute_control(obs, {})
    it = pilot.compute_control(obs, {})


def advance():
    global it
    lines.clear()
    calls.clear()
    stack = []
    try:
        marker, value = next(it)
        frame = it
        while frame is not None:
            stack.append(frame.gi_code.co_qualname)
            frame = frame.gi_yieldfrom
        values = np.asarray(value).reshape(-1).tolist()
    except StopIteration as result:
        if control is not None:
            if not np.array_equal(result.value, expected) or not np.array_equal(pilot.ref, control.ref):
                raise RuntimeError('A breakpoint affected the decision')
        it = None
        marker, values = 0, []
    return json.dumps((marker, values, stack, calls, lines), allow_nan=False, separators=(',', ':'))


def callback():
    lines.clear()
    calls.clear()
    # The released step_callback ignores *args and tests the pilot clock.
    end = bool(pilot.step_callback())
    if control is not None and bool(control.step_callback()) != end:
        raise RuntimeError('A breakpoint affected termination')
    return json.dumps((end, calls, lines))
