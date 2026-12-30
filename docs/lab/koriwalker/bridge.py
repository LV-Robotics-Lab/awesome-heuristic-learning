"""Pause the reviewed controllers after actual assignments, tests and returns."""
import ast
import json
import sys

import numpy as np
from js import walker_entry


def give(line, value):
    yield line, value, sys._getframe(1).f_code.co_qualname
    return value


class Pause(ast.NodeTransformer):
    @staticmethod
    def pause(node, expression):
        call = ast.Call(ast.Name('give', ast.Load()), [ast.Constant(node.lineno), expression], [])
        return ast.copy_location(ast.YieldFrom(call), node)

    def visit_If(self, node):
        self.generic_visit(node)
        node.test = self.pause(node, node.test)
        return node

    def visit_Return(self, node):
        node.value = self.pause(node, node.value)
        return node

    def assigned(self, node, targets):
        # Only simple variables, attributes, tuple unpacking and list/array
        # elements occur here. No controller computation is repeated.
        reads = [ast.parse(ast.unparse(t), mode='eval').body for t in targets]
        value = reads[0] if len(reads) == 1 else ast.Tuple(reads, ast.Load())
        ast.increment_lineno(value, node.lineno - 1)
        return [node, ast.copy_location(ast.Expr(self.pause(node, value)), node)]

    def visit_Assign(self, node):
        return self.assigned(node, node.targets)

    def visit_AugAssign(self, node):
        return self.assigned(node, [node.target])


monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Walker')
helpers = {id(fn): name for name, fn in (
    ('np.clip', np.clip), ('np.array', np.array), ('min', min),
    ('max', max), ('len', len), ('map', map), ('float', float))}


def entered(code, offset):
    walker_entry(code.co_qualname)


def called(code, offset, fn, arg):
    key = helpers.get(id(fn))
    if key is not None:
        walker_entry(code.co_qualname + ' › ' + key)


monitor.register_callback(tool, monitor.events.PY_START, entered)
monitor.register_callback(tool, monitor.events.CALL, called)


def compile_source(filename, text, name, verify):
    program = dict(np=np, give=give, __name__='observed')
    twin = dict(np=np, __name__='published')
    if verify:
        exec(compile(text, filename, 'exec'), twin)
    tree = ast.parse(text, filename=filename)
    [method] = [fn for fn in ast.walk(tree) if isinstance(fn, ast.FunctionDef) and fn.name == 'step_heuristic']
    Pause().visit(method)
    exec(compile(ast.fix_missing_locations(tree), filename, 'exec'), program)
    cls = program[name]
    flags = monitor.events.PY_START | monitor.events.CALL
    monitor.set_local_events(tool, cls.step_heuristic.__code__, flags)
    if name == 'Step':
        monitor.set_local_events(tool, cls.__init__.__code__, flags)
    return program, twin if verify else None


def prepare(step, gym, verify):
    global policies, baseline, current
    policies = compile_source('biped_policy.py', step, 'Step', verify)
    baseline = compile_source('gym.py', gym, 'BipedalWalkerHeuristics', verify)
    current = None


def restart():
    global current
    if current is not None:
        current.close()
        current = None


def make(module, mode):
    if mode == 'gym':
        return module['BipedalWalkerHeuristics']()
    if mode == 'feedback':
        return module['Step']()
    if mode != 'nofoot':
        raise ValueError(mode)
    p = module['PARAMS'].copy()
    p[16] = p[17] = 0
    return module['Step'](p)


def init(mode):
    global actor, reference, gym
    gym = mode == 'gym'
    module, twin = baseline if gym else policies
    reference = make(twin, mode) if twin is not None else None
    actor = make(module, mode)
    return json.dumps([status(), None if gym else actor.p])


def status():
    if gym:
        return actor.state, actor.moving_leg, float(actor.supporting_knee_angle)
    return actor.mode+1, actor.leg, actor.k


def begin(frame):
    global current, expected
    if current is not None:
        raise RuntimeError('Previous decision did not finish')
    obs = np.asarray(frame.to_py(), dtype=np.float32)
    if reference is not None:
        expected = reference.step_heuristic(obs.copy())
    current = actor.step_heuristic(obs)


def encode(x):
    if isinstance(x, (np.ndarray, np.generic)):
        return x.tolist()
    raise TypeError(type(x))


def advance():
    global current
    try:
        line, value, owner = next(current)
    except StopIteration as result:
        line, value, owner = 0, result.value, None
        current = None
        if reference is not None:
            if expected.dtype != value.dtype or not np.array_equal(expected, value):
                raise ValueError('Instrumented action differs from original')
            keys = ('state', 'moving_leg', 'supporting_leg', 'supporting_knee_angle') if gym else ('mode', 'leg', 'k')
            if any(getattr(reference, k) != getattr(actor, k) for k in keys):
                raise ValueError('Instrumented memory differs from original')
    return json.dumps([line, value, status(), owner], default=encode,
                      allow_nan=False, separators=(',', ':'))
