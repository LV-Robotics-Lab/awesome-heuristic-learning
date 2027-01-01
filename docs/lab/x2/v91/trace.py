"""Suspend the original evaluator and the X2 tracker at selected executed statements.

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

# Public revision 1ea3412. Suspend after statements, or before taking a branch.
after = {
    E: {159,165,169,174,176,178,180,182,183,185,188,189,190,192,198,203,212,222},
    C: {115,117,118,122,133,135,140,145,146,148},
}
tests = {E: {164,177,216}, C: {134,143}}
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
        if n == 115:
            return [int(loc['step']), int(loc['length'])]
        if n == 117:
            return [int(loc['n'])]
        if n == 118:
            return [int(loc['k'])]
        if n == 122:
            return [len(loc['history'])]
        if n == 133:
            rows = loc['rows']
            return [len(rows), float(rows[-1, 10+3]), float(rows[-1,41+3])]
        if n == 135:
            return [float(x) for x in loc['rows'][0,3:6]]
        if n == 140:
            return [int(x2_abi.lag()), int(loc['phase']), float(loc['p'].out[3]),
                    float(loc['self'].state.qpos[2]), float(loc['self'].state.qpos[10])]
        if n == 145:
            return [int(loc['self'].guards), int(loc['self'].observer_guards)]
        if n in (146, 148):
            return [float(loc['result'][3]), int(loc['p'].faults)]
    d = loc['data']
    if n == 159:
        return [5*loc['lag'],loc['steps'],5*loc['age'],loc['model'].geom_quat[0].tolist()]
    if n == 165:
        o = loc['obs']
        return [len(o.gyro), float(np.linalg.norm(o.gyro[-1])), len(loc['view'])]
    if n == 169:
        return [float(loc['target'][3]), float(loc['target'][9])]
    if n == 174:
        return [int(loc['late']),int(loc['blocked'])]
    if n == 176:
        return [int(loc['arrives']-loc['tick'])]
    if n in (178,180):
        return [int(loc['due'][-1][0]),len(loc['due'])]
    if n in (182,188):
        return [float(d.ctrl[3]),len(loc['due'])]
    if n == 183:
        return [len(loc['issued'])]
    if n == 185:
        return [int(loc['push_at']),float(loc['push_dir']),float(loc['real'].push if loc['real'] else .5)]
    if n == 189:
        return [*map(float,loc['model'].actuator_forcerange[3])]
    if n == 190:
        return [loc['j']+1,float(d.time),float(d.qpos[10])]
    if n == 192:
        return [len(loc['stream'].rows)]
    if n == 198:
        return [int(d.ncon)]
    if n == 203:
        return [float(loc['body'][0][0,2]),float(loc['ref'].pos[loc['k']+1,0,2])]
    if n == 212:
        k=loc['k']+1
        return [float(loc['total']) / (.1*k),float(loc['sums']['body_position_m']) * 1000 / k]
    if n == 222:
        row = loc['result'].copy()
        row['clip'] = Path(row['clip']).stem
        row['guards'] = int(context.controller.guards)
        row['observer_guards'] = int(context.controller.observer_guards)
        row['faults'] = int(context.controller.planner.faults)
        return [row]
    raise ValueError((file,n))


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
            label = 'evaluate.episode' if self.file == E else 'Controller.act'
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
        if (self.file, n) in ((E, 167),):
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
    body = path.read_text()
    code = ast.parse(body)
    visitor = Trace(path.name)
    code = visitor.visit(code)
    assert visitor.modified == after[path.name] | tests[path.name]
    module.__dict__.update(steps=steps, checkpoint=checkpoint, branch=branch, _observe=_observe)
    exec(compile(ast.fix_missing_locations(code), str(path), 'exec'), module.__dict__)


def prepare():
    global context
    instrument(evaluate)
    instrument(controller)
    for module, funcs in [
        (mujoco, 'mj_forward mj_step mj_resetData mj_setConst mj_kinematics mj_objectVelocity mju_mat2Quat mju_mulQuat mju_quat2Mat mj_differentiatePos'),
        (plant, 'limit_speed height_threshold'),
        (motion, 'body_state'),
        (motion.Reference, 'window'),
        (score, 'reward errors failed'),
        (randomize, 'plant start hardware'),
        (sensors.Stream, 'sample packet'),
        (controller, 'check'),
        (controller.Controller, 'reset reference allocate_rows'),
        (controller.Planner, 'reset clear finish'),
        (evaluate, 'perturb rng_for head_geom'),
    ]:
        prefix = module.__name__.split('.')[-1]
        for name in funcs.split():
            setattr(module, name, tracked(prefix + '.' + name, getattr(module, name)))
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
    assert mode in ('official', 'official_delay', 'clean', 'mismatch', 'push', 'hardware')
    assert clip in ('dance','squat_and_reach') and seed in (0, 1, 2)
    path = Path('/x2/examples') / (clip + '.npz')
    if clip not in context.clips:
        ref = motion.load(path)
        assert ref.qpos.flags.c_contiguous
        context.clips[clip] = ref
    run = evaluate.episode(context.controller, context.model, context.clips[clip], path, seed, mode, 50, timed)
    return advance()


def advance():
    return json.dumps(next(run), separators=(',', ':'), allow_nan=False, default=float)
