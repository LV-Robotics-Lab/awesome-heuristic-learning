"""Yield only at operations in the verified zirui/evocode files.

The predictor and evaluator keep their own arithmetic, loops, clipping, site
indices, shape validation and reductions. Only the MuJoCo binding is replaced
with the browser's 4.2.0 solver. Generator boundaries let the viewer stop on
a real expression without calculating the rest of the frame first.
"""
import ast
import json
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace

import numpy as np

data = sys.modules['data'] = ModuleType('data')
exec(compile(Path('/data.py').read_bytes(), '/data.py', 'exec'), vars(data))
mj = sys.modules['mujoco'] = ModuleType('mujoco')


class Model:
    @classmethod
    def from_xml_path(cls, path):
        if path != '/hand.xml':
            raise ValueError('Unexpected model')
        return SimpleNamespace(jnt_range=limits)


class Data:
    def __init__(self, model):
        self.qpos = np.zeros(22)


def mj_forward(model, sim):
    sim.site_xpos = np.frombuffer(engine.forward(*sim.qpos).to_py(),'f8').reshape(26, 3)


mj.MjModel, mj.MjData, mj.mj_forward = Model, Data, mj_forward

# Only observe calls made by the reviewed code. Python 3.14 reports distinct
# start and resume events, including each actual iteration of a generator.
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Dex5-S')
owners, calls = {}, []
events = monitor.events


def entry(code, offset, *args):
    calls.append(owners[code])


def called(code, offset, fn, *args):
    name = getattr(fn, '__name__', '')
    if name in ('predict', 'evaluate', 'sequences', 'enumerate') or not name:
        return
    if name in ('instrumented', 'exec', 'str', 'dict', 'len', 'round', 'list', 'perf_counter',
                'float', 'zip', 'setdefault', 'read_bytes', 'with_name', 'Path'):
        return
    calls.append(owners[code] + ' › ' + name)


monitor.register_callback(tool, events.PY_START, entry)
monitor.register_callback(tool, events.PY_RESUME, entry)
monitor.register_callback(tool, events.CALL, called)


def observe(code, owner):
    owners[code] = owner
    monitor.set_local_events(tool, code, events.PY_START | events.PY_RESUME | events.CALL)


observe(data.sequences.__code__, 'evaluate › sequences')


def stop(row, key, expression='None'):
    return ast.parse(f'yield ({row}, {key!r}, {expression})').body[0]


def terminal(node, sign):
    # Evaluate a return expression exactly once and expose its actual value.
    assign = ast.Assign([ast.Name('_answer', ast.Store())], node.value)
    return [assign, stop(sign * node.lineno, 'result' if sign < 0 else 'return', '_answer'),
            ast.Return(ast.Name('_answer', ast.Load()))]


class Policy(ast.NodeTransformer):
    values = {'x': ('bones', '(x[0,1],y[0,1],z[0,1])'),
              'a': ('angles', 'a[:,1]'), 'c': ('opposition', 'c'), 'd': ('square', 'd'),
              'q': ('thumb', 'q'), 'b': ('spread', '(i,b)')}

    def visit_Assign(self, node):
        target = node.targets[0]
        key = target.id if isinstance(target, ast.Name) else target.elts[0].id
        return [node, stop(node.lineno, *self.values[key])]

    def visit_For(self, node):
        self.generic_visit(node)
        node.body.insert(0, stop(node.lineno, 'digit', 'i'))
        return node

    def visit_Expr(self, node):
        key = node.value.func.attr
        return [node, stop(node.lineno, key, 'q' if key == 'append' else '(i,q[-4:])')]

    def visit_Return(self, node):
        return terminal(node, 1)


class Evaluator(ast.NodeTransformer):
    def visit_Call(self, node):
        if isinstance(node.func, ast.Name) and node.func.id == 'predict':
            return ast.YieldFrom(node)
        return self.generic_visit(node)

    def visit_For(self, node):
        self.generic_visit(node)
        if node.lineno == 31:
            node.body.insert(0, stop(-31, 'input', '(name,i,p)'))
        return node

    def visit_Assign(self, node):
        self.generic_visit(node)
        fields = {35: ('clip', 'prev'), 38: ('sites', 'robot[i]'), 45: ('mean', 'metrics')}
        return [node, stop(-node.lineno, *fields[node.lineno])] if node.lineno in fields else node

    def visit_Expr(self, node):
        if node.lineno == 37:
            return [node, stop(-37, 'forward', 'sim.qpos')]
        if node.lineno == 42:
            return [node, stop(-42, 'errors', 'errors[name][-1]')]
        return node

    def visit_Return(self, node):
        return terminal(node, -1)


def instrumented(source, path, mode):
    if path != candidate or mode != 'exec' or source != Path(candidate).read_bytes():
        raise ValueError('Unexpected candidate')
    tree = Policy().visit(ast.parse(source))
    code = compile(ast.fix_missing_locations(tree), path, mode)
    predict, = [c for c in code.co_consts if getattr(c, 'co_name', '') == 'predict']
    observe(predict, 'evaluate › predict')
    return code


def selected(split):
    global hand
    for index, (name, points) in enumerate(data.sequences(split)):
        hand = index // 4
        if (subject < 0 or subject == hand) and (gesture == 'all' or gesture == name):
            yield name, points


source = ast.parse(Path('/lab.py').read_bytes())
evaluator = Evaluator().visit(source)
lab = {'__name__': 'lab', '__file__': '/lab.py', 'compile': instrumented}
exec(compile(ast.fix_missing_locations(evaluator), '/lab.py', 'exec'), lab)
lab['sequences'] = selected
observe(lab['evaluate'].__code__, 'evaluate')


def configure(api, options):
    global engine, limits, split, gesture, subject, candidate
    engine = api
    limits = np.frombuffer(api.limits.to_py(),'f8').reshape(22, 2)
    split, gesture, subject, candidate = json.loads(options)
    reset()
    return [sys.version.split()[0], np.__version__]


def reset():
    global iterator
    calls.clear()
    iterator = lab['evaluate'](Path(candidate), split)


def resume():
    calls.clear()
    row, key, value = next(iterator)
    # No synthetic performance numbers in the score or in comparisons.
    if key == 'result':
        value.pop('seconds')
        try:
            next(iterator)
        except StopIteration as done:
            assert done.value is value
    if key == 'input':
        value = (hand, *value)
    return json.dumps([row, key, value, calls], default=lambda x: x.tolist(), allow_nan=False)
