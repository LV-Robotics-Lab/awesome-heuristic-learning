"""Observe verified Python expressions and advance the real stroke a step at a time."""
import ast
from collections import Counter
import json
import os
from pathlib import Path
import sys
from types import ModuleType
import numpy as np
import cv2
import scipy

BASE = Path('/game')
sys.path[:0] = [str(BASE/'env'), str(BASE)]
import mj
sys.modules['mujoco'] = mj
cv2.setNumThreads(1)
frames = {}
paths = Counter()
run = None
batch = 1
until = 0
last_changes = 0


def trail(frame):
    active = []
    while frame is not None:
        name = frames.get(frame.f_code)
        if name is not None:
            active.append(name)
        frame = frame.f_back
    return tuple(reversed(active))


def started(code, offset):
    paths[trail(sys._getframe(1))] += 1


def call(code, offset, target, arg):
    name = getattr(target, "__name__", None)
    if name in ('connectedComponentsWithStats', 'sorted', 'max'):
        paths[trail(sys._getframe(1)) + (name,)] += 1


def mark(kind, line, state):
    owner = trail(sys._getframe(1))
    result = dict(kind=kind, source=line, owner=owner,
                  calls=[(p, n) for p, n in paths.items()], **state)
    paths.clear()
    return result


def xy(z):
    return [float(z.real), float(z.imag)]


def fit_record(fit):
    if fit is None:
        return {'viable': False}
    ref, hit, end = fit[0]
    return dict(viable=True, posture=[float(x) for x in ref.cue],
                slope=float(ref.slope), hit=float(hit), end=float(end))


def stop(kind, line, value):
    """Return the same object to the original expression after suspension."""
    if kind == 'components':
        state = dict(pixels=value.tolist())
    elif kind == 'centers':
        state = dict(centers=[xy(z) for z in value])
    elif kind in ('direct', 'bank', 'combo', 'kick'):
        ordered = sorted(value, key=lambda v: v[0], reverse=True)
        state = dict(count=len(value), options=[[float(s), *xy(z)] for s, z in ordered[:20]])
    elif kind == 'velocity':
        state = dict(velocity=xy(value[1]))
    elif kind == 'drive':
        state = dict(drive=float(value))
    elif kind in ('fit', 'adjust'):
        state = fit_record(value)
    elif kind == 'transfer':
        state = dict(offset=float(value[0]), ratio=float(value[1]))
    elif kind == 'ready':
        state = dict(steps=len(value), end=float(value[-1]))
    else:
        raise ValueError(kind)
    yield mark(kind, line, state)
    return value


def snapshot(i, d, ctrl, target, contacts, dropped, peak, prehit, bad, count):
    global until, last_changes
    delta = len(contacts)+len(dropped)
    if i+1 < min(until+batch, count) and delta == last_changes:
        return
    last_changes = delta
    state = dict(step=i+1, time=d.time, ctrl=ctrl.tolist(), target=target.tolist(),
                 joints=d.qpos[:7].tolist(), speed=d.qvel[:7].tolist(),
                 contacts=[[a, b, t] for (a, b), t in contacts.items()],
                 dropped=dropped, peak=peak, prehit=prehit, bad=sorted(bad))
    yield mark('step', 164, state)
    until = i+1


def pause(kind, expr):
    node = ast.Call(ast.Name('_bill_stop', ast.Load()),
                    [ast.Constant(kind), ast.Constant(expr.lineno), expr], [])
    return ast.copy_location(ast.YieldFrom(node), expr)


def instrument(tree, file):
    functions = {x.name: x for x in tree.body if isinstance(x, ast.FunctionDef)}
    if file == 'solution.py':
        # All four candidate lists evaluate left to right in the original sum.
        obs, options, choose = functions['play'].body
        first = obs.value.generators[0].iter.args[0].generators[0]
        first.iter = pause('components', first.iter)
        obs.value = pause('centers', obs.value)
        node = options.value
        for tag in ('kick', 'combo', 'bank'):
            assert isinstance(node.op, ast.Add)
            node.right = pause(tag, node.right)
            node = node.left
        assert isinstance(node, ast.ListComp)
        options.value.left.left.left = pause('direct', node)
        choose.value = pause('velocity', choose.value)
    elif file == 'env/run.py':
        stages = {75: 'drive', 76: 'fit', 79: 'transfer', 80: 'adjust'}
        for node in functions['stroke'].body:
            if node.lineno in stages:
                assert isinstance(node, ast.Assign)
                node.value = pause(stages[node.lineno], node.value)
    elif file == 'env/robot.py':
        for node in functions['execute'].body:
            if node.lineno == 137:
                assert isinstance(node, ast.Assign)
                node.value = pause('ready', node.value)
            if node.lineno == 160:
                assert isinstance(node, ast.For)
                expr = ast.parse('yield from _bill_sample(i, d, ctrl, target, contacts, dropped, peak, prehit, bad, len(time))').body[0]
                ast.increment_lineno(expr, node.end_lineno-1)
                node.body.append(expr)
    return ast.fix_missing_locations(tree)


def load(name, file):
    path = BASE / file
    source = path.read_text(encoding='utf-8')
    namespace = ModuleType(name)
    namespace.__file__ = str(path)
    namespace._bill_stop = stop
    namespace._bill_sample = snapshot
    sys.modules[name] = namespace
    tree = instrument(ast.parse(source, filename=str(path)), file)
    exec(compile(tree, str(path), 'exec'), vars(namespace))
    return namespace


policy = load('solution', 'solution.py')
robot = load('robot', 'env/robot.py')
game = load('run', 'env/run.py')
import reach


def episode(rgb, model, balls):
    global until, last_changes
    centers, velocity = yield from policy.play(rgb)
    plan = yield from game.stroke(model, centers, velocity)
    if plan is None:
        yield mark('unreachable', 92, dict(ok=False))
        return
    last_changes = 0
    until = 0
    shot = yield from robot.execute(model, balls, plan)
    yield mark('done', 190, dict(ok=bool(shot['ok']), sunk=shot['sunk'], hit=float(shot['hit']),
                    positions=shot['positions'].tolist(), maxSpeed=shot['max_joint_speed'].tolist()))


def setup():
    monitor = sys.monitoring
    tool = next(i for i in range(5, -1, -1) if monitor.get_tool(i) is None)
    monitor.use_tool_id(tool, 'Panda shot')
    ev = monitor.events
    monitor.register_callback(tool, ev.PY_START, started)
    monitor.register_callback(tool, ev.CALL, call)
    for mod, prefix, names in (
        (policy, '', 'play F T B H R K'),
        (robot, 'robot.', 'execute initialize model'),
        (game, '', 'layout stroke transfer'),
        (reach, 'reach.', 'find adjust _candidates _margin _motion _ik _clear _within_torque'),
        (mj, '', 'mj_forward mj_fwdPosition mj_jac mj_solveM mj_rne'),
    ):
        for name in names.split():
            fn = getattr(mod, name)
            frames[fn.__code__] = prefix+name
    frames[episode.__code__] = 'episode'
    for code in frames:
        events = ev.PY_START | (ev.CALL if code is policy.play.__code__ else 0)
        monitor.set_local_events(tool, code, events)
    return json.dumps(dict(python=sys.version.split()[0], numpy=np.__version__,
                           opencv=cv2.__version__, scipy=scipy.__version__))


def begin(group, seed, buffer):
    global run
    if run is not None:
        run.close()
    paths.clear()
    balls = game.layout(group, seed)
    model = robot.model(len(balls))
    robot.initialize(model, balls, robot.PARK)
    rgb = np.frombuffer(buffer.to_py(), np.uint8).reshape(500, 1000, 3)
    run = episode(rgb, model, balls)
    result = dict(balls=balls, nq=model.nq, nv=model.nv, ngeom=model.ngeom,
                  calls=[(p, n) for p, n in paths.items()])
    paths.clear()
    return json.dumps(result, allow_nan=False)


def advance(size):
    global batch
    batch = max(1, min(18800, int(size)))
    packet = next(run)
    return json.dumps(packet, allow_nan=False)
