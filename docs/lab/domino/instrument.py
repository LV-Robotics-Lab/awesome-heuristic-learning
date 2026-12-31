"""Pause the pinned NumPy policy and the two independent simulation loops.

Only the named definitions below are compiled. sim.run keeps its original
stopping conditions and reads MuJoCo's rotation matrices at 33-step boundaries.
"""
import ast
import json
import math
from types import SimpleNamespace

import numpy as np
import arena

N = 14
n = np
calls = []
scope = []
scores = {}
sides = []
session = None


def note(path, repeat=1):
    if calls and calls[-1][0] == path:
        calls[-1][1] += repeat
    else:
        calls.append([path, repeat])


def call(name, fn, *args, **kw):
    scope.append(name)
    note(' › '.join(scope))
    try:
        return fn(*args, **kw)
    finally:
        scope.pop()


def weighted(w, x):
    note('act › matmul')
    y = w @ x
    scores.update(weights=w.tolist(), values=y.tolist())
    return y


class Observe(ast.NodeTransformer):
    def visit_Call(self, node):
        name = ast.unparse(node.func)
        if name.endswith(('.argmax', '.clip')):
            name = node.func.attr
        self.generic_visit(node)
        return ast.copy_location(ast.Call(ast.Name('call', ast.Load()),
                                         [ast.Constant(name), node.func, *node.args], node.keywords), node)

    def visit_BinOp(self, node):
        self.generic_visit(node)
        if isinstance(node.op, ast.MatMult):
            return ast.copy_location(ast.Call(ast.Name('weighted', ast.Load()), [node.left, node.right], []), node)
        return node


def compile_part(text, path, names):
    tree = ast.parse(text)
    tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef) and f.name in names]
    assert {f.name for f in tree.body} == set(names)
    for f in tree.body:
        if f.name in ('scene', 'layout', 'act'):
            Observe().visit(f)
        parts = []
        for j, stmt in enumerate(f.body):
            last = j == len(f.body) - 1 or stmt.lineno != f.body[j + 1].lineno
            if f.name == 'run' and stmt.lineno == 23:
                stmt.value = ast.Call(ast.Name('call', ast.Load()), [ast.Constant('setup'), stmt.value.func, *stmt.value.args], [])
            if f.name == 'setup' and stmt.lineno == 8:
                stmt.value = ast.Call(ast.Name('call', ast.Load()), [ast.Constant('layout'), stmt.value.func, *stmt.value.args], [])
            if f.name == 'run' and isinstance(stmt, ast.For):
                step, hit, end = stmt.body
                assert (step.lineno, hit.lineno, end.lineno) == (27, 28, 29)
                # The browser divides the call into three display slices. No
                # test, observer or control is inserted between these slices.
                step.value = ast.YieldFrom(step.value)
                end.test = ast.Call(ast.Name('decision', ast.Load()), [end.test, ast.Name('d', ast.Load())], [])
                stmt.body = [step, hit, *ast.parse('d.hit = hit; yield 28').body, end, *ast.parse('yield 29').body]
            if f.name == 'act' and isinstance(stmt, ast.Return):
                parts += [ast.Assign([ast.Name('result', ast.Store())], stmt.value)]
            else:
                parts.append(stmt)
            if f.name == 'act' and last:
                parts += ast.parse(f'yield observe({stmt.lineno},locals())').body
            if f.name == 'run' and stmt.lineno == 25:
                parts += ast.parse('d.hit = hit; yield 25').body
        f.body = parts
    exec(compile(ast.fix_missing_locations(tree), path, 'exec'), globals())


def install(base, sim, final):
    compile_part(base, 'base.py', ['scene'])
    compile_part(sim, 'sim.py', ['layout', 'setup', 'run'])
    compile_part(final, 'evolve/final.py', ['act'])


def observe(line, values):
    if line == 3:
        return line, {k: values[k].tolist() for k in ('c', 'd', 'e')}
    if line == 5:
        return line, {'r': values['r'].tolist(), 'u': values['u'].tolist()}
    if line == 6:
        return line, {'x': values['x'].tolist()}
    if line == 7:
        return line, dict(i=int(values['i']), **scores)
    if line == 8:
        return line, {'angle': float(values['result'][1])}
    return line, {}


def model(n, dt, mu):
    key = f'{n}-{round(mu*100)}'
    assert dt == .003 and key == arena.key()
    note(f'{scope[0]} › setup › model')
    return SimpleNamespace(nbody=n+1, side=active)


def decision(ok, d):
    d.passed = bool(ok)
    note(scope[0] + ' › hit.all')
    return ok


class mj:
    @staticmethod
    def MjData(m):
        size = m.nbody - 1
        d = SimpleNamespace(qpos=np.zeros(7*size), qvel=np.zeros(6*size), xmat=np.zeros((size+1, 9)),
                            contact=[], passed=False)
        sides[m.side] = d
        note(f'{scope[0]} › setup › MjData')
        return d

    @staticmethod
    def mj_forward(m, d):
        note(f'{scope[0]} › setup › mj_forward')
        collisions = arena.reset(m.side, d.qpos, d.qvel).to_py()
        d.contact = [SimpleNamespace(geom=[a,b], dist=c) for a,b,c in collisions]

    @staticmethod
    def mj_step(m, d, nstep):
        assert nstep == 33
        for k in range(3):
            arena.step(m.side, 11)
            note(f'{scope[0]} › mj_step', 11)
            if k == 2:
                d.xmat[:, 8] = arena.axis(m.side).to_py()
            yield 27


def drive(seed):
    global active
    scope[:] = ['layout']
    p, t = layout(seed)
    yield 16, dict(xy=np.column_stack((p.real, p.imag)).tolist(), angles=t.tolist())
    scope[:] = ['act']
    for pos, data in act(p, t):
        if pos == 7:
            i = data['i']
        if pos == 8:
            yaw = data['angle']
        yield pos, data
    sides[:] = [None, None]
    jobs = [run((seed, -1, 0.)), run((seed, i, yaw))]
    results = [None, None]
    frames = [0, 0]
    while not all(results):
        pos = None
        ended = []
        # Both generators pause after the same number of physics steps.
        # After a verdict, keep that board exactly as it was at termination.
        for active, job in enumerate(jobs):
            if results[active]:
                continue
            scope[:] = ['run[' + str(active) + ']']
            try:
                at = next(job)
                assert pos is None or at == pos
                pos = at
                if pos == 27:
                    frames[active] += 1
            except StopIteration as outcome:
                results[active] = list(map(int, outcome.value[3:]))
                ended.append(active)
        if ended:
            # An unfinished peer yields on the same line where this one returned.
            assert pos is None or pos == 29
        if pos is not None:
            yield pos, dict(frames=frames, results=results, hit=[v.hit.astype(int).tolist() for v in sides])
        else:
            yield (29 if all(results[a][0] for a in ended) else 30), dict(
                frames=frames, results=results, hit=[v.hit.astype(int).tolist() for v in sides], last=True)


def start(seed):
    global session
    calls.clear()
    scores.clear()
    session = drive(int(seed))


def advance():
    pos, data = next(session)
    data.update(pos=pos, calls=calls)
    raw = json.dumps(data, allow_nan=False, separators=(',', ':'))
    calls.clear()
    return raw
