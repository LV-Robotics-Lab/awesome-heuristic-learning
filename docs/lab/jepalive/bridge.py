"""Cooperatively suspend the two reviewed programs at their existing API calls."""
import ast
import json
from pathlib import Path
import sys
import types

import js
import numpy as np

ROOT = Path('/piper')
program = None
visits = []
events = {}


def look():
    response = yield 'look', None
    frame = np.asarray(response.to_py(), dtype=np.uint8)
    if frame.shape != (320 * 240 * 3,):
        raise ValueError('Expected a 320 × 240 head-camera image')
    return frame.reshape(240, 320, 3)


def step(target):
    yield 'act', np.asarray(target, dtype=float).tolist()


def describe(kind, value):
    """Yield measurements without replacing the policy's return values."""
    if kind == 'pts':
        sample = [int(np.count_nonzero(m)) for m in value]
    elif kind == 'loc':
        count = len(value)
        z = value.mean() if count else 0j
        sample = [count, float(z.real), float(z.imag)]
    else:
        sample = value.tolist()
    yield kind, sample
    return value


def detected(result, detector):
    ref = detector.reference
    yield 'detect', [bool(result), len(detector.recent),
                     None if ref is None else float(ref.real),
                     None if ref is None else float(ref.imag)]
    return result


paired = (ROOT / "paired").exists()


class Suspend(ast.NodeTransformer):
    """Turn existing control flow into resumable Python generators.

    No numeric expression, task branch, threshold or motion argument changes.
    Helper events return the same objects the original calls returned.
    """
    def visit_FunctionDef(self, node):
        self.generic_visit(node)
        if node.name == 'go':
            # The original first statement in go is a nonlocal declaration.
            assert isinstance(node.body[0], ast.Nonlocal)
            note = ast.parse("yield 'go', [L, H, I.start]").body[0]
            for part in ast.walk(note):
                ast.copy_location(part, node.body[1])
            # Stop after the first real assignment. Stopping before it
            # would highlight t = A[I].copy() before its value exists.
            assert isinstance(node.body[1], ast.Assign)
            node.body.insert(2, note)
        return node

    def visit_Assign(self, node):
        self.generic_visit(node)
        if (paired and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name)
                and node.targets[0].id == 's' and isinstance(node.value, ast.IfExp)
                and 35 <= node.lineno <= 65):
            # The fixed program selects its arm before estimating x. Only the
            # side-based assignment reads the image-derived grasp position.
            position = 'x.real' if 'x.real' in ast.unparse(node.value) else 'None'
            info = ast.parse(f"yield 'arm', [j, s, {position}]").body[0]
            for part in ast.walk(info):
                ast.copy_location(part, node)
            return [node, info]
        return node

    def visit_Call(self, node):
        self.generic_visit(node)
        name = ast.unparse(node.func)
        if name in ('look', 'act', 'step', 'go', 'B', 'C', 'F', 'policy.run'):
            new = ast.YieldFrom(node)
        elif name in ('pts', 'loc', 'policy.pts', 'policy.loc', 'ik'):
            kind = ast.Constant(name.split('.')[-1])
            new = ast.YieldFrom(ast.Call(ast.Name('_show', ast.Load()), [kind, node], []))
        elif name == 'detector.update':
            new = ast.YieldFrom(ast.Call(ast.Name('_check', ast.Load()),
                              [ast.YieldFrom(node), ast.Name('detector', ast.Load())], []))
        else:
            return node
        return ast.copy_location(new, node)


def compile_module(name):
    path = ROOT / (name + '.py')
    tree = ast.parse(path.read_text(), filename=str(path))
    if name == 'tracking':
        # Scoring stays outside the controller, in the worker.
        tree.body = [node for node in tree.body if getattr(node, 'name', '') != 'evaluate_reactive']
    tree = ast.fix_missing_locations(Suspend().visit(tree))
    module = types.ModuleType(name)
    module.__dict__.update(_show=describe, _check=detected)
    sys.modules[name] = module
    code = compile(tree, str(path), 'exec')
    exec(code, vars(module))
    return module


policy = compile_module('policy')
tracking = compile_module('tracking')
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'PiPER RGB trace')


def start(code, offset):
    frame = sys._getframe(1)
    stack = []
    while frame and frame.f_code in events:
        stack.append(events[frame.f_code])
        frame = frame.f_back
    if stack:
        js.piper_enter(' › '.join(reversed(stack)))


def visit(code, line):
    visits.append(line if code.co_filename.endswith('/policy.py') else -line)


def follow(code, source):
    if code.co_name.startswith('<'):
        return
    events[code] = source + code.co_name
    mask = monitor.events.PY_START | monitor.events.PY_RESUME
    if source:
        mask |= monitor.events.LINE
    monitor.set_local_events(tool, code, mask)
    for sub in code.co_consts:
        if isinstance(sub, types.CodeType):
            follow(sub, source)


monitor.register_callback(tool, monitor.events.PY_START, start)
monitor.register_callback(tool, monitor.events.PY_RESUME, start)
monitor.register_callback(tool, monitor.events.LINE, visit)
for fn in (policy.run, policy.ik, policy.pts, policy.loc):
    follow(fn.__code__, 'policy.')
for fn in (tracking.run, tracking.SettledLetter.__init__, tracking.SettledLetter.update):
    follow(fn.__code__, 'tracking.')
for fn in (look, step):
    follow(fn.__code__, '')


def reset(task, reactive, seed, shifted, key):
    global program
    if program is not None:
        program.close()
    visits.clear()
    home = np.asarray(key.to_py()).copy()
    program = tracking.run(look, step, home) if reactive else policy.run(task, look, step)
    if paired:
        return 'null'
    rng = np.random.default_rng(seed)
    n = dict(tracking=1, jepa=4, cube=1, marker=2)[task]
    if shifted:
        while True:
            delta = rng.uniform(-0.020, 0.020, (n, 2))
            if np.max(np.abs(delta)) > 0.012:
                break
    else:
        delta = rng.uniform(-0.012, 0.012, (n, 2))
    return json.dumps(delta.tolist())


def pull(image=None):
    visits.clear()
    try:
        name, args = program.send(image)
    except StopIteration:
        name, args = 'stop', None
    return json.dumps([name, args, visits], allow_nan=False, separators=(',', ':'))

