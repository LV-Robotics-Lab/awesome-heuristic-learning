"""Suspend the original evaluator and its two act calls at selected executed statements.

No expression is evaluated twice. The on-disk sources, reset sequence, solver,
score and every branch condition are the originals. C functions get separate
entry counters in the WebAssembly module.
"""
import ast
import functools
import gc
import importlib
import json
from pathlib import Path
import sys
from types import SimpleNamespace

import numpy as np
import mujoco
import x2_abi
from cbwbt import evaluate, motion, plant, sensors, score, randomize
import controller


E = 'evaluate.py'
C = 'controller.py'

# These are source line numbers in 94e310af. A checkpoint is a suspension
# after the statement, or after testing a condition and before taking its arm.
after = {
    E: {159, 165, 169, 174, 178, 180, 182, 183, 185, 188, 189, 190, 192, 199, 204, 212, 214, 227},
    C: {237, 240, 249, 251, 256, 262, 309, 311, 326, 333},
}
tests = {E: {164, 177, 218}, C: {323, 328}}
stack, calls = [], []
current = {}
run = None
context = None


def record(label):
    stack.append(label)
    name = ' › '.join(stack)
    if calls and calls[-1][0] == name:
        calls[-1][1] += 1
    else:
        calls.append([name, 1])


def tracked(label, fn):
    @functools.wraps(fn)
    def call(*args, **kw):
        record(label)
        try:
            return fn(*args, **kw)
        finally:
            stack.pop()
    return call


def steps(label):
    def wrap(fn):
        @functools.wraps(fn)
        def call(*args, **kw):
            record(label)
            try:
                return (yield from fn(*args, **kw))
            finally:
                stack.pop()
        return call
    return wrap


def _observe(fn):
    return tracked('observe', fn)


def values(file, n, loc, test):
    if test is not None:
        return [bool(test)]
    if file == C:
        if n == 237:
            return [len(loc['preview'])]
        if n == 240:
            return [loc['n'], loc['step'], loc['k']]
        if n in (249, 251):
            return list(loc['rows'].shape)
        if n == 256:
            d, lag = loc['self'].state, loc['lag']
            return [(lag % 16) * 5, float(d.qpos[2]), ((lag // 16) % 4) * 5, lag]
        if n in (262, 326, 333):
            a = loc['result'] if n == 262 else loc['self'].out
            return [float(np.max(np.abs(a)))]
        if n == 309:
            m = loc['model']
            return [float(m.geom_friction[m.geom_priority == 1, 0][0])]
        if n == 311:
            return [int(loc['phase'])]
    d = loc['data']
    knee = int(loc['controller'].robot.knee[0])
    if n == 159:
        return [5*loc['lag'], loc['steps'], len(plant.DRIVEN), loc['age'] * 5]
    if n == 165:
        o = loc['obs']
        return [len(o.gyro), float(np.linalg.norm(o.gyro[-1])), len(loc['view']), 10 + 2*len(plant.JOINTS)]
    if n == 169:
        return [float(loc['target'][k]) for k in loc['controller'].robot.knee]
    if n == 174:
        return [int(loc['late'] * 5), int(loc['blocked'])]
    if n in (178, 180):
        return [int(loc['due'][-1][0]), int(loc['lag'] * 5), int(loc['late'] * 5)]
    if n in (182, 188):
        return [float(d.ctrl[knee]), len(loc['due'])]
    if n == 183:
        return [len(loc['issued']), len(plant.JOINTS)]
    if n == 185:
        return [int(loc['push_at']), float(np.rad2deg(loc['push_dir'])),
                float(loc['real'].push if loc['real'] else .5)]
    if n == 189:
        return [*map(float, loc['model'].actuator_forcerange[knee])]
    if n == 190:
        return [loc['j']+1, float(d.time), float(d.qpos[knee+7])]
    if n == 192:
        return [len(loc['stream'].rows)]
    if n == 199:
        return [int(d.ncon)]
    if n == 204:
        return [float(loc['body'][0][plant.ANCHOR, 2]), float(loc['ref'].pos[loc['k']+1, plant.ANCHOR, 2])]
    if n == 214:
        return [float(loc['total']) / (.1 * (loc['k']+1))]
    if n == 212:
        return [float(loc['sums']['body_position_m']) * 1000 / (loc['k']+1)]
    if n == 227:
        row = loc['result'].copy()
        row['clip'] = Path(row['clip']).stem
        row['faults'] = context.controller.planner.faults
        row['guards'] = context.controller.guards
        return [row]
    raise ValueError((file, n))


def checkpoint(file, n, loc, test=None):
    global current
    if file == E:
        current = loc
    k = current.get('k', 0)
    args = values(file, n, loc, test)
    owner = ' › '.join(stack)
    data = current['data']
    event = [file, n, owner, calls.copy(), args, k]
    if file == E and n == 159:
        # Numeric views remain alive until reset. They are copied, never sent
        # across workers as borrowed pointers.
        ref = current['ref']
        event.append([mujoco.ptr(data.pool), mujoco.ptr(np.require(ref.qpos, float, 'C')),
                      len(ref), int(data.pool.size), int(current['push_at'])])
    calls.clear()
    return event


def branch(file, n, condition, loc):
    yield checkpoint(file, n, loc, condition)
    return condition


class Trace(ast.NodeTransformer):
    def __init__(self, file):
        self.file = file
        self.modified = set()

    def visit_FunctionDef(self, node):
        if self.file == E and node.name == 'observe':
            node.decorator_list.append(ast.Name('_observe', ast.Load()))
        if node.name == 'episode' or self.file == C and node.name == 'act':
            label = 'evaluate.episode' if self.file == E else (
                'Controller.act' if node.lineno == 235 else 'Planner.act')
            node.decorator_list.append(ast.Call(ast.Name('steps', ast.Load()), [ast.Constant(label)], []))
        return self.generic_visit(node)

    def generic_visit(self, node):
        super().generic_visit(node)
        if not isinstance(node, ast.stmt):
            return node
        n = node.lineno
        head = [ast.Constant(self.file), ast.Constant(n)]
        scope = ast.Call(ast.Name('locals', ast.Load()), [], [])
        if n in tests[self.file]:
            assert isinstance(node, ast.If)
            self.modified.add(n)
            node.test = ast.YieldFrom(ast.Call(ast.Name('branch', ast.Load()), [*head, node.test, scope], []))
        if (self.file, n) in ((E, 167), (C, 262)):
            assert isinstance(node, ast.Assign) and node.value.func.attr == 'act'
            node.value = ast.YieldFrom(node.value)
        if n in after[self.file]:
            assert n not in self.modified
            self.modified.add(n)
            mark = ast.Expr(ast.Yield(ast.Call(ast.Name('checkpoint', ast.Load()), [*head, scope], [])))
            return [node, ast.copy_location(mark, node)]
        return node


def instrument(module):
    path = Path(module.__file__)
    code = ast.parse(path.read_text())
    visitor = Trace(path.name)
    code = visitor.visit(code)
    assert visitor.modified == after[path.name] | tests[path.name]
    module.__dict__.update(steps=steps, checkpoint=checkpoint, branch=branch, _observe=_observe)
    exec(compile(ast.fix_missing_locations(code), str(path), 'exec'), module.__dict__)


def prepare(level):
    global context
    instrument(evaluate)
    instrument(controller)
    for module, funcs in [
        (mujoco, 'mj_forward mj_step mj_resetData mj_setConst mj_kinematics mj_objectVelocity mj_differentiatePos mj_comPos mju_mat2Quat'),
        (plant, 'limit_speed height_threshold full'),
        (motion, 'body_state'),
        (motion.Reference, 'window'),
        (score, 'reward errors failed'),
        (randomize, 'plant start hardware'),
        (sensors.Stream, 'sample packet'),
        (controller, 'reference check describe sole_rows'),
        (controller.Controller, 'reset'),
        (controller.Planner, 'reset'),
        (evaluate, 'perturb rng_for head_geom'),
    ]:
        prefix = module.__name__.split('.')[-1]
        for name in funcs.split():
            setattr(module, name, tracked(prefix + '.' + name, getattr(module, name)))
    controller.LEVEL = level
    controller.compiled = mujoco.compiled
    clock = SimpleNamespace(thread_time=x2_abi.now, process_time=x2_abi.now, perf_counter=x2_abi.now)
    controller.time = evaluate.time = clock
    context = SimpleNamespace(model=mujoco.MjModel(), controller=controller.Controller(mujoco.MjModel()), clips={})
    calls.clear()


def restart(clip, seed, mode, timed):
    global run, current
    if run is not None:
        run.close()
    run = None
    current = {}
    gc.collect()
    assert not stack
    calls.clear()
    assert mode in ('official', 'official_delay', 'clean', 'hardware', 'push')
    assert clip == plant.ASSETS.name and seed in (0, 1, 2)
    path = Path('/x2/examples') / (clip + '.npz')
    if clip not in context.clips:
        ref = motion.load(path)
        assert ref.qpos.flags.c_contiguous
        context.clips[clip] = ref
    run = evaluate.episode(context.controller, context.model, context.clips[clip], path, seed, mode, 50, timed)
    return advance()


def advance():
    return json.dumps(next(run), separators=(',', ':'), allow_nan=False, default=float)
