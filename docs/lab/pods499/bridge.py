"""Execute a pinned play(), drive() and trial() in the simulation worker.

Extra string yields implement breakpoints. Only the original tuple yields cross
the control boundary. The score module still counts and limits those tuples.
"""
import ast
from pathlib import Path
from types import CodeType, ModuleType, SimpleNamespace
import json
import sys
import js
import numpy as np


class MjModel:
    @staticmethod
    def from_xml_string(xml):
        # The released scene builds its own model at every new start.
        info = json.loads(js.pods_model(xml))
        m = SimpleNamespace(geom_bodyid=np.array(info['ids'], dtype=np.int32))
        m.body = lambda name: SimpleNamespace(id=info['body'][name])
        m.geom = lambda name: SimpleNamespace(id=info['geom'][name])
        m.site = lambda name: SimpleNamespace(id=info['site'][name])
        return m


class MjData:
    def __init__(self, m):
        self.qpos = np.frombuffer(js.pods_reset().to_py(), dtype=np.float64).copy()
        self.ctrl = np.zeros(6)
        self.warning = SimpleNamespace()
        self.contact = SimpleNamespace()
        self.initial = True


def mj_forward(m, d):
    if d.initial:
        js.pods_start(*d.qpos, *d.ctrl)
        d.initial = False
    js.pods_forward()
    packet = np.frombuffer(js.pods_data().to_py(), dtype=np.float64)
    d.qpos[:] = packet[:20]
    d.site_xpos = packet[20:23].reshape(1, 3)
    d.warning.number = packet[23:31].astype(np.int32)
    d.contact.geom = packet[31:].astype(np.int32).reshape(-1, 2)


def mj_step(m, d, nstep):
    assert nstep == 10
    js.pods_step()


mj = ModuleType('mujoco')
mj.MjModel, mj.MjData = MjModel, MjData
mj.mj_forward, mj.mj_step = mj_forward, mj_step
sys.modules['mujoco'] = mj

monitor = sys.monitoring
profiler = monitor.PROFILER_ID
monitor.use_tool_id(profiler, 'Two earbuds')
ev = monitor.events
labels = {}
seen = []
# Negative numbers index the joint evaluator section of the Original tab.
# The experiment body and the score heading precede score.py's first line.
score_offset = len(Path('/experiment.py').read_text().split('\n'))+1
encoder = None
native = {id(fn): fn.__name__ for fn in (
    np.exp, np.acos, np.angle, np.linspace, np.linalg.norm, np.max,
    np.count_nonzero, np.flatnonzero, np.random.default_rng, mj_step, mj_forward)}


def report(frame, tail):
    while frame and frame.f_code in labels:
        tail.append(labels[frame.f_code])
        frame = frame.f_back
    js.pods_enter(' › '.join(reversed(tail)))


def entered(code, offset):
    report(sys._getframe(1), [])


def called(code, offset, fn, arg):
    name = native.get(id(fn))
    if name:
        report(sys._getframe(1), [name])


def visited(code, line):
    if code.co_filename == '/experiment.py':
        line = -line
    elif code.co_filename == '/score.py':
        line = -score_offset-line
    elif code.co_filename != '/policy499.py':
        return
    if not seen or seen[-1] != line:
        seen.append(line)


def yielded(code, offset, value):
    visited(code, sys._getframe(1).f_lineno)


def read_z(code, offset, value):
    global encoder
    assert isinstance(value, float)
    encoder = value


def watch(code):
    for fn in code.co_consts:
        if isinstance(fn, CodeType):
            labels[fn] = fn.co_name
            events = ev.PY_START | ev.PY_RESUME | ev.CALL | ev.LINE | ev.PY_YIELD
            if fn.co_filename == '/experiment.py' and fn.co_name == '<lambda>':
                # The first lambda in trial supplies z(). The second is the
                # unused gap function. If a gap is ever read, read_z fails.
                labels[fn] = 'z'
                events |= ev.PY_RETURN
            monitor.set_local_events(profiler, fn, events)
            watch(fn)


for event, callback in ((ev.PY_START, entered), (ev.PY_RESUME, entered),
                        (ev.CALL, called), (ev.LINE, visited),
                        (ev.PY_YIELD, yielded), (ev.PY_RETURN, read_z)):
    monitor.register_callback(profiler, event, callback)


def loc(node, source):
    # Instrumentation must never introduce fictitious source lines.
    for item in ast.walk(node):
        if 'lineno' in item._attributes:
            ast.copy_location(item, source)
    return node


def pause(name, source):
    return loc(ast.Expr(ast.Yield(ast.Constant(name))), source)


def relay(header, source):
    return [loc(x, source) for x in ast.parse(header).body]


class Suspend(ast.NodeTransformer):
    def __init__(self, name):
        self.name = name

    def visit_For(self, node):
        self.generic_visit(node)
        n = node.lineno
        if self.name == 'score' and n == 29:
            assert node.iter.func.id == 'enumerate' and node.iter.args[0].id == 'gen'
            # Relay debugger pauses without counting them as motor commands.
            node.target = loc(ast.Name('_item', ast.Store()), node)
            node.iter = loc(ast.Name('gen', ast.Load()), node)
            node.body[:0] = relay('if type(_item) is str:\n yield _item\n continue\nk += 1\near,u = _item', node)
            return [*relay('k = -1', node), node]
        if self.name == 'experiment' and n == 46:
            assert node.iter.func.attr == 'plan'
            iterator = ast.copy_location(ast.Assign(
                [loc(ast.Name('_driver', ast.Store()), node)], node.iter), node)
            node.target = loc(ast.Name('_item', ast.Store()), node)
            node.iter = loc(ast.Name('_driver', ast.Load()), node)
            node.body[:0] = relay('if type(_item) is str:\n yield _item\n continue\ni,name,u = _item', node)
            node.body.insert(2, pause('command', node))
            return [iterator, node]
        if self.name == 'policy499' and n == 12:
            assert node.iter.func.id == 'linspace'
            node.body.insert(0, pause('interpolate', node))
        return node

    def visit_If(self, node):
        self.generic_visit(node)
        if self.name == 'policy499':
            if node.lineno == 13:
                node.body.append(pause('probe', node))
            elif node.lineno == 16:
                # gate is read-only and tests if the encoder was called on
                # this resume. It cannot change the control branch.
                return [node, *relay('if _gate(): yield "decision"', node)]
            elif node.lineno == 18:
                node.body.append(pause('offset', node))
        return node

    def visit_Assign(self, node):
        n = node.lineno
        if self.name == 'score' and n == 38:
            assert node.value.func.attr == 'trial'
            node.value = ast.copy_location(ast.YieldFrom(node.value), node.value)
        if self.name == 'policy499':
            # Line 7 also updates l. Stop only after the pose is unpacked.
            if n == 7 and not isinstance(node.targets[0], ast.Tuple):
                return node
            key = {7:'select', 8:'aim', 9:'elbow', 10:'shoulder', 11:'grip'}.get(n)
        elif self.name == 'experiment':
            key = {32:'boot', 33:'look', 47:'apply'}.get(n)
        else:
            key = None
        return [node, pause(key, node)] if key else node

    def visit_Expr(self, node):
        if self.name == 'experiment':
            key = {48:'move', 56:'contacts', 93:'score'}.get(node.lineno)
            if key:
                expected = {'move':'mj_step', 'contacts':'append', 'score':'append'}[key]
                assert node.value.func.attr == expected
                return [node, pause(key, node)]
        return node


def module(name, keep=None, **bindings):
    file = '/'+name+'.py'
    tree = ast.parse(Path(file).read_bytes(), file)
    if keep:
        tree.body = [fn for fn in tree.body if isinstance(fn, ast.FunctionDef) and fn.name in keep]
        assert len(tree.body) == len(keep)
    tree = ast.fix_missing_locations(Suspend(name).visit(tree))
    code = compile(tree, file, 'exec')
    if name in ('policy499', 'experiment', 'score'):
        watch(code)
    mod = ModuleType(name)
    mod.__dict__.update(bindings)
    exec(code, vars(mod))
    return mod


scene = module('scene')
policy = module('policy')
program = module('policy499', _gate=lambda: encoder is not None)
experiment = module('experiment', {'reset', 'observe', 'trial'}, scene=scene, policy=policy, np=np, mj=mj)
score = module('score', {'measure'}, run_path=lambda path: vars(program), experiment=experiment,
               np=np, policy=policy)
heights, ticks = [x for x in program.play.__code__.co_consts if isinstance(x, bytes)]
assert len(heights) == len(ticks) == 11


def reset(seed, stress):
    global stream
    if 'stream' in globals():
        stream.close()
    stream = score.measure(('/policy499.py', seed, stress, None, 499))
    assert next(stream) == 'boot'
    return json.dumps([heights.decode(), ticks.decode()])


def advance():
    global encoder
    seen.clear()
    encoder = None
    try:
        op = next(stream)
    except StopIteration as end:
        assert seen[-1] == -score_offset-43
        return json.dumps(['result', seen, seen[-1], end.value], allow_nan=False)
    trial = stream.gi_yieldfrom.gi_frame
    env = trial.f_locals
    line = -trial.f_lineno
    value = None
    if op == 'look':
        value = env['eye'].tolist()
    elif op == 'apply':
        js.pods_send(*env['d'].ctrl)
    elif op == 'move':
        pass
    elif op == 'contacts':
        value = env['row']
    elif op == 'score':
        # Keep the final verdict hidden until the timeout check in measure().
        ear = env['results'][-1]
        value = [env['i'], ear['lift_ticks'], ear['floor_fraction'], ear['final_xy_mm']]
    else:
        play = env['_driver'].gi_frame.f_locals['gen'].gi_frame
        a = play.f_locals
        line = play.f_lineno
        if op == 'select':
            value = [a[k] for k in ('i','j','r','x','y','a')]
        elif op == 'aim':
            value = [a['p'].real, a['p'].imag]
        elif op == 'elbow':
            value = a['b']
        elif op == 'shoulder':
            value = a['s']
        elif op == 'grip':
            value = a['g']
        elif op == 'offset':
            value = [a['r'], a['w'].real, a['w'].imag]
        elif op == 'decision':
            value = [encoder, a['j'], a['r']]
        elif op == 'interpolate':
            value = a['q'][2]
        elif op == 'probe':
            value = [encoder, a['q'][2]]
        elif op == 'command':
            value = [env['name'], env['i'], env['u'].tolist()]
        else:
            raise ValueError(op)
    return json.dumps([op, seen, line, value], separators=(',', ':'), allow_nan=False)
