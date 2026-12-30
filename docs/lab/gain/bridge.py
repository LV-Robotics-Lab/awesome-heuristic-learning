"""Run the pinned RGB policy and the arena's numerical functions in Pyodide.

The arena's process manager and unrelated imports are omitted. Only trial()
and its step() gain suspension points. The controller is compiled unchanged.
"""
import ast
import json
import sys
from collections import deque
from functools import lru_cache
from pathlib import Path
from types import CodeType, ModuleType, SimpleNamespace

import js
import numpy as np


def doubles(buf):
    return np.asarray(buf.to_py(), dtype='f8')


class Model:
    def __init__(self, fields):
        self.nv = fields['nv']
        self.initial = np.array(fields['qpos'])
        self.jnt_range = np.array(fields['range']).reshape(-1, 2)
        self.actuator_ctrlrange = np.array(fields['bounds']).reshape(-1, 2)
        self.bodies = fields['bodies']
        self.joints = fields['joints']
        self.sites = fields['sites']
        self.pos = np.array(fields['pos']).reshape(-1, 3)

    def body(self, name):
        ix = self.bodies[name]
        return SimpleNamespace(id=ix, pos=self.pos[ix])

    @staticmethod
    def from_xml_path(path):
        # The policy loads this relative path, even on non-cube tasks.
        # The arena opens its own absolute path for the simulated world.
        if path == 'scene/cube.xml':
            return static_cube
        if path == '/scene/'+scene+'.xml':
            return active
        raise ValueError('Unexpected model path')


class Data:
    def __init__(self, m):
        self.m = m
        self.qpos = m.initial.copy()
        self.qvel = np.zeros(m.nv)
        self.ctrl = np.zeros(len(m.actuator_ctrlrange))
        n = len(m.pos)
        self.xfrc_applied = np.zeros((n, 6))
        self.xpos = np.zeros((n, 3))
        self.xmat = np.zeros((n, 9))
        self.site_xpos = np.zeros((len(m.sites), 3))

    def body(self, key):
        ix = self.m.bodies[key]
        return SimpleNamespace(id=ix, xpos=self.xpos[ix], xmat=self.xmat[ix])

    def joint(self, key):
        a, b = self.m.joints[key]
        return SimpleNamespace(qpos=self.qpos[a:b])

    def site(self, key):
        return SimpleNamespace(xpos=self.site_xpos[self.m.sites[key]])

    def sync(self, packed):
        state = doubles(packed)
        off = 0
        for a in (self.qpos, self.qvel, self.xpos, self.xmat, self.site_xpos):
            a.flat[:] = state[off:off+a.size]
            off += a.size
        assert off == len(state)


def mj_forward(m, d):
    assert d.m is m is active
    d.sync(js.hg_reset(*d.qpos, *d.ctrl, *m.pos.ravel()))


def mj_step(m, d, nstep):
    assert d.m is m is active and nstep == 4
    # Only a planar force on one body is used. Nothing reads qpos or qvel
    # inside a 20-step block. They are synchronized at mj_fwdPosition.
    selected = np.flatnonzero(np.any(d.xfrc_applied, axis=1))
    assert len(selected) <= 1
    b = int(selected[0]) if len(selected) else 0
    js.hg_step(b, *d.xfrc_applied[b, :2], *d.ctrl)


def mj_fwdPosition(m, d):
    assert d.m is m is active
    d.sync(js.hg_refresh())


def mj_kinematics(m, d):
    assert d.m is m is static_cube
    tool = doubles(js.hg_kin(*d.qpos)).reshape(2, 12)
    for key, link in zip(('Ltool','Rtool'), tool):
        b = d.body(key)
        b.xpos[:] = link[:3]
        b.xmat[:] = link[3:]


def mj_comPos(m, d):
    assert d.m is m is static_cube
    js.hg_com()


def mj_jac(m, d, pos, rot, p, body):
    assert d.m is m is static_cube
    J = doubles(js.hg_jac(body, *p)).reshape(6, m.nv)
    pos[:] = J[:3]
    rot[:] = J[3:]


def mju_mat2Quat(q, mat):
    q[:] = doubles(js.hg_quat(*mat))


def mju_quat2Vel(v, q, dt):
    v[:] = doubles(js.hg_vel(dt, *q))


class Renderer:
    def __init__(self, m, height, width):
        assert m is active
        self.size = (height, width, 3)
        self.scene = SimpleNamespace(flags={})

    def update_scene(self, d, camera):
        assert d.m is active
        self.camera = camera

    def render(self):
        assert self.scene.flags[mj.mjtRndFlag.mjRND_SHADOW] == 0
        raw = js.hg_rgb(self.camera).to_py()
        return np.frombuffer(raw, dtype=np.uint8).reshape(self.size)


mj = ModuleType('mujoco')
mj.MjModel, mj.MjData, mj.Renderer = Model, Data, Renderer
mj.mjtRndFlag = SimpleNamespace(mjRND_SHADOW='shadow')
for fn in (mj_forward, mj_step, mj_fwdPosition, mj_kinematics, mj_comPos, mj_jac, mju_mat2Quat, mju_quat2Vel):
    setattr(mj, fn.__name__, fn)
sys.modules['mujoco'] = mj

# Trace the running Python frames. The arena is the second file in Original.
mon = sys.monitoring
tool = mon.PROFILER_ID
mon.use_tool_id(tool, 'JEPA-HL')
events = mon.events
labels = {}
native = {id(f): f.__name__ for f in (mj_step, mj_fwdPosition, mj_kinematics,
          mj_comPos, mj_jac, mju_mat2Quat, mju_quat2Vel, Renderer.update_scene, Renderer.render)}
native.update({id(np.linalg.solve):'np.linalg.solve', id(np.nonzero):'np.nonzero',
               id(np.argwhere):'np.argwhere', id(np.linalg.norm):'np.linalg.norm', id(np.clip):'np.clip'})
lines, masks = [], []


def report(frame, words):
    while frame and frame.f_code in labels:
        words.append(labels[frame.f_code])
        frame = frame.f_back
    if words:
        js.hg_enter(' › '.join(reversed(words)))


def enter(code, offset):
    frame = sys._getframe(1)
    report(frame, [])
    if labels[code] == 'V':
        masks.append(int(np.count_nonzero(frame.f_locals['m'])))


def call(code, offset, fn, arg):
    if fn is np.argwhere and isinstance(arg, np.ndarray):
        masks.append(int(np.count_nonzero(arg)))
    name = native.get(id(getattr(fn, '__func__', fn)))
    if name:
        report(sys._getframe(1), [name])


def visit(code, line):
    row = -line if code.co_filename == '/arena.py' else line
    if not lines or lines[-1] != row:
        lines.append(row)


def yielded(code, offset, value):
    # A one-line loop can re-yield with PY_RESUME but no new LINE event.
    visit(code, sys._getframe(1).f_lineno)


def watch(code):
    for child in code.co_consts:
        if isinstance(child, CodeType):
            labels[child] = child.co_name
            mon.set_local_events(tool, child, events.PY_START | events.PY_RESUME | events.CALL | events.LINE | events.PY_YIELD)
            watch(child)


for event, hook in ((events.PY_START, enter), (events.PY_RESUME, enter), (events.CALL, call), (events.LINE, visit), (events.PY_YIELD, yielded)):
    mon.register_callback(tool, event, hook)


def pause(label, node):
    return ast.copy_location(ast.Expr(ast.Yield(ast.Constant(label))), node)


class Suspend(ast.NodeTransformer):
    """Add breakpoints after existing operations, without replacing the math."""
    def visit_Expr(self, node):
        if node.lineno in (137, 145):
            assert isinstance(node.value, ast.Call) and node.value.func.id == 'step'
            return ast.copy_location(ast.Expr(ast.YieldFrom(node.value)), node)
        return self.generic_visit(node)

    def visit(self, node):
        if not isinstance(node, ast.stmt):
            return super().visit(node)
        n = node.lineno
        out = super().visit(node)
        events = {32:'limit', 35:'set', 36:'physics', 38:'poses', 130:'start',
                  136:'target', 142:'shift', 146:'judge'}
        if n in events and node.col_offset in (4, 8, 12, 16):
            # Statements to the right of an inline "if" have larger offsets.
            return [out, pause(events[n], node)]
        return out


def build(config):
    global active, static_cube, scene, task, seeds, arena, policy
    a = json.loads(config)
    task = a['task']
    scene = 'jepa' if task == 'push' else task
    active, static_cube = Model(a['live']), Model(a['cube'])
    seeds = json.loads(Path('/manifest.json').read_text())['seeds'][task]
    policy = ModuleType('candidate')
    src = compile(Path('/policy.py').read_bytes(), '/policy.py', 'exec')
    watch(src)
    exec(src, vars(policy))

    # No installation code, process pool, filesystem setup or torch import.
    # setup() settles the scene using the unchanged, non-suspending step().
    tree = ast.parse(Path('/arena.py').read_bytes(), filename='/arena.py')
    tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef) and
                 f.name in {'gains','step','setup','reached','environment','trial'}]
    assert len(tree.body) == 6
    lib = dict(np=np, mj=mj, policy=policy, R=Path('/'), deque=deque, lru_cache=lru_cache)
    original = compile(tree, '/arena.py', 'exec')
    watch(original)
    exec(original, lib)
    arena = lib.copy()
    tree.body = [f for f in tree.body if f.name in {'trial','step'}]
    traced = ast.fix_missing_locations(Suspend().visit(tree))
    code = compile(traced, '/arena.py', 'exec')
    watch(code)
    exec(code, arena)
    if a['shift'] == 'unit':
        arena['gains'] = lambda _: np.ones(3)


def photo(k, name, rgb):
    masks.clear()
    js.hg_exposed(k, name, rgb)


def reset(layout):
    global trial
    assert isinstance(layout, int) and 1 <= layout <= len(seeds)
    if 'trial' in globals():
        trial.close()
    masks.clear()
    trial = arena['trial'](task, seeds[layout-1], photos=photo)
    first = resume()
    assert json.loads(first)['op'] == 'start'
    return first


def resume():
    lines.clear()
    try:
        op = next(trial)
    except StopIteration as end:
        result = end.value
        if result['error'] and not result['error'].startswith(('ValueError ', 'IndexError ', 'FloatingPointError ')):
            raise RuntimeError(result['error'])
        result['seed'] = str(result['seed'])
        return json.dumps(dict(op='result', result=result, lines=lines, masks=masks), allow_nan=False)
    a = trial.gi_frame.f_locals
    state = dict(op=op, k=a['k'], lines=lines, masks=masks, peak=a['peak'])
    if op == 'start':
        state.update(seed=str(a['seed']), gains=a['gain'].tolist(), at=a['at'], push='JEPA'[a['idx']] if a['pulse'] else '',
                     initial=a['init'].tolist())
    elif op == 'target':
        stream = a['stream']
        while getattr(stream, 'gi_yieldfrom', None) is not None:
            stream = stream.gi_yieldfrom
        if getattr(stream, 'gi_frame', None):
            state['line'] = stream.gi_frame.f_lineno
        state['target'] = a['cmd'].tolist()
    elif op == 'shift':
        state['jump'] = a['jump']
    elif op == 'judge':
        state.update(flags=list(a['flags']), hold=a['_']+1)
    elif trial.gi_yieldfrom is not None:
        paused = trial.gi_yieldfrom.gi_frame
        b = paused.f_locals
        state.update(line=-paused.f_lineno, part=b.get('i', 0), hold=a.get('_', -1)+1)
        if op == 'limit':
            state['delta'] = float(np.max(np.abs(b['delta'])))
        if op == 'set':
            state['control'] = b['d'].ctrl.tolist()
            state['pulse'] = b['pulse'] if b['i']==1 else None
    return json.dumps(state, allow_nan=False, separators=(',', ':'))
