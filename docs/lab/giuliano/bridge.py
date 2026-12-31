"""Host the pinned Python modules in Pyodide. No access to reference runs.

The controller executes without rewriting. trial.trial gains observation
and command suspension points. Only the camera raster kernel, model/data
bindings and the inner Audit.record loop cross into single-thread WASM.
"""
import ast
import json
import sys
from pathlib import Path
from types import CodeType, ModuleType, SimpleNamespace

import cv2
import numpy as np


def field(key, size, kind='f8'):
    return np.frombuffer(api.field(key).to_py(), kind).reshape(-1, size)


def lookup(keys, value):
    return keys.index(value) if isinstance(value, str) else int(value)


class Model:
    def __init__(self, meta):
        self.__dict__.update(meta)
        for key in ('geom_type', 'geom_size', 'geom_rgba', 'geom_bodyid', 'body_jntadr',
                    'body_pos', 'jnt_range', 'jnt_qposadr', 'qpos0'):
            # Preserve the source's float32 material multiplication and rounding.
            setattr(self, key, np.array(meta[key], dtype='f4' if key == 'geom_rgba' else (
                'i4' if key in ('geom_type', 'geom_bodyid', 'body_jntadr', 'jnt_qposadr') else 'f8')))

    def body(self, value):
        i = lookup(self.bodies, value)
        return SimpleNamespace(id=i, name=self.bodies[i], pos=self.body_pos[i],
                               jntadr=self.body_jntadr[i:i+1])

    def geom(self, value):
        i = lookup(self.geoms, value)
        return SimpleNamespace(id=i, name=self.geoms[i])


def template(task, side):
    if task != meta['task'] or side != meta['side']:
        raise ValueError('RNG / model mismatch')
    return Model(meta)


class MjData:
    def __init__(self, model):
        self.model = model
        self.qpos = model.qpos0.copy()
        self.ctrl = np.zeros(model.nu)

    def joint(self, name):
        i = lookup(self.model.joints, name)
        addr = self.model.jnt_qposadr
        end = addr[i+1] if i+1 < len(addr) else self.model.nq
        return SimpleNamespace(qpos=self.qpos[addr[i]:end])

    def body(self, name):
        return SimpleNamespace(xpos=self.xpos[self.model.body(name).id])

    @property
    def xpos(self):
        return field('xpos', 3)

    @property
    def xmat(self):
        return field('xmat', 9)

    @property
    def geom_xpos(self):
        return field('geom_xpos', 3)

    @property
    def geom_xmat(self):
        return field('geom_xmat', 9)

    @property
    def warning(self):
        return SimpleNamespace(number=np.array([api.warnings()]))

    @property
    def time(self):
        return api.elapsed()


def mj_forward(m, d):
    api.initialize(m.body_pos, d.qpos, d.ctrl)


def raster(xyz, tri, width, height, colors, lit):
    if lit or (width, height) != (1320, 960):
        raise ValueError('Only the policy camera is bound')
    data = api.raster(np.ascontiguousarray(xyz), tri, colors, len(xyz), len(tri))
    return np.frombuffer(data.to_py(), 'u1').reshape(height, width, 3), None


def record(self, m, d, t):
    # world.c runs the five mj_step / read_contacts iterations as a single
    # operation. This Python trial never uses the accumulated arrays until judge.
    api.record(t, d.ctrl)


def collect(log, t):
    n = len(log.items)
    log.trace = field('trace', meta['nq'])
    log.dense = field('contacts', n, 'i4').reshape(t, 5, n)
    log.flags = np.bitwise_or.reduce(log.dense, axis=1)
    log.loads = field('loads', 8, 'f8').reshape(t, 5, n, 8)
    log.forbidden = field('illegal', meta['ngeom'], 'i4')
    log.worst = api.worst()


sys.modules['mujoco'] = SimpleNamespace(
    MjData=MjData, mj_forward=mj_forward,
    mjtGeom=SimpleNamespace(mjGEOM_BOX=6, mjGEOM_SPHERE=2, mjGEOM_CAPSULE=3, mjGEOM_CYLINDER=5))
sys.modules['numba'] = SimpleNamespace(njit=lambda **kw: lambda fn: fn)


class Pause(ast.NodeTransformer):
    # Insert only at the specified statement types in the checked trial.py.
    # These are observer pauses. Inputs, sends, iteration bounds and the
    # complete original verifier remain in the upstream interpreter frame.
    sites = {
        (179, ast.Assign): "yield ('setup', 0, str(seed))",
        (196, ast.Expr): "yield ('settle', t, None)",
        (206, ast.Expr): "yield ('rgb', t, obs[-1]['sha256'])",
        (210, ast.Assign): "yield ('command', t, cursor(gen, v))",
        (213, ast.Expr): "yield ('step', t, visitor.events[-1]['start_tick'] if visitor and visitor.events else None)",
        (218, ast.Expr): "yield ('rest', t, None)",
    }

    def __init__(self):
        self.hits = []

    def generic_visit(self, node):
        key = (getattr(node, 'lineno', 0), type(node))
        value = super().generic_visit(node)
        seq = [value]
        if key in ((204, ast.Assign), (210, ast.Assign), (218, ast.For)):
            # Publish any helper returns before a new exposure, command
            # assignment or the first rest step after StopIteration.
            self.hits.append(key)
            gate = ast.parse("if pending(): yield ('drain', t, None)").body[0]
            seq.insert(0, ast.increment_lineno(gate, key[0]-1))
        if key in self.sites:
            self.hits.append(key)
            seq.append(ast.increment_lineno(ast.parse(self.sites[key]).body[0], key[0]-1))
        if len(seq) > 1:
            return seq
        if key == (219, ast.Assign):
            self.hits.append(key)
            return [ast.increment_lineno(ast.parse('collect(log,t)').body[0], 218), value]
        return value


def cursor(gen, v):
    while gen.gi_yieldfrom is not None:
        gen = gen.gi_yieldfrom
    frame = gen.gi_frame
    # In the pen branch zip() resumes two separate move generators and
    # play() sends the second vector. Keep both generator counters.
    payload = {'targets': list(map(float, v)), 'segments': segments.copy()}
    segments.clear()
    return frame.f_lineno, payload


def module(name):
    f = '/' + name + '.py'
    code = Path(f).read_bytes()
    mod = sys.modules[name] = ModuleType(name)
    if name == 'trial':
        adapter = Pause()
        code = adapter.visit(ast.parse(code, f))
        if len(adapter.hits) != 10:
            raise ValueError('Unexpected harness')
        mod.collect, mod.cursor = collect, cursor
        mod.pending = lambda: bool(events)
    executable = compile(code, f, 'exec')
    exec(executable, mod.__dict__)
    watch(executable)
    return mod


# Monitor actual entries, including resumed generators. The output queue
# preserves helper returns during a single synchronous policy.send() call.
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'RGB tabletop')
active = False
monitored = set()
calls, lines, events, segments = [], [], [], []


def path(frame, leaf=None):
    stack = [leaf] if leaf else []
    while frame and frame.f_code in monitored:
        c = frame.f_code
        label = c.co_name if '<locals>' in c.co_qualname else c.co_qualname
        if label == 'record':
            label = 'Audit.record'
        stack.append(label)
        frame = frame.f_back
    if stack:
        calls.append(' › '.join(reversed(stack)))


def enter(c, offset):
    if active:
        path(sys._getframe(1))


def call(c, offset, func, first):
    if active and (func is cv2.inRange or func is cv2.findNonZero):
        path(sys._getframe(1), 'cv2.' + func.__name__)


def emit(kind, row, data=None, tick=None):
    events.append([kind, row, data, tick, calls.copy(), lines.copy()])
    calls.clear()
    lines.clear()


def line(c, number):
    if not active:
        return
    if c.co_filename == '/trial.py':
        lines.append(-number)
    elif c.co_filename == '/policy.py':
        lines.append(number)
        if c.co_name == 'play':
            if number == 65:
                emit('retry', number)
            elif number == 117:
                emit('side', 116, int(sys._getframe(1).f_locals['side']))
            elif number == 61:
                emit('placed', 60, int(sys._getframe(1).f_locals['j']))


def yielded(c, offset, value):
    # A loop such as "for ...: tick(...)" can yield repeatedly from a
    # single source line without a separate LINE notification each time.
    if active:
        frame = sys._getframe(1)
        if c.co_name == 'move' and c.co_filename == '/policy.py':
            loc = frame.f_locals
            segments.append([int(loc['arm']), int(loc['k']), int(loc['ticks'])])
        row = frame.f_lineno * (-1 if c.co_filename == '/trial.py' else 1)
        if not lines or lines[-1] != row:
            lines.append(row)


def returned(c, offset, result):
    if not active:
        return
    frame = sys._getframe(1)
    name = c.co_name
    row = frame.f_lineno
    if name == 'mask':
        emit('mask', row, [frame.f_locals['rgb'], len(result)])
    elif name == 'angle':
        emit('angle', row, float(result))
    elif name == 'glyph':
        x, a = result
        seen = frame.f_back.f_lineno == 72
        emit('revisit' if seen else 'glyph', row,
             [int(frame.f_locals['j']), float(x.real), float(x.imag), float(a)])
    elif name in ('pick', 'put'):
        args = frame.f_locals
        x = args['x']
        emit(name, row, [int(args['i']), float(x.real), float(x.imag), float(args['h'])])


def watch(code):
    for c in code.co_consts:
        if not isinstance(c, CodeType):
            continue
        if c.co_name not in ('<genexpr>', '<listcomp>'):
            attach(c)
        watch(c)


def attach(c):
    monitored.add(c)
    e = monitor.events
    mask = e.PY_START | e.PY_RESUME
    if c.co_filename in ('/policy.py', '/trial.py'):
        mask |= e.LINE | e.PY_YIELD
    if c.co_filename == '/policy.py' and c.co_name in ('glyph', 'mask', 'angle', 'pick', 'put'):
        mask |= e.PY_RETURN
    if c.co_name == 'mask':
        mask |= e.CALL
    monitor.set_local_events(tool, c, mask)


for event, handler in (('PY_START', enter), ('PY_RESUME', enter), ('PY_RETURN', returned),
                       ('CALL', call), ('LINE', line), ('PY_YIELD', yielded)):
    monitor.register_callback(tool, getattr(monitor.events, event), handler)
for fn in (mj_forward, record, raster, template, collect):
    attach(fn.__code__)
world = module('world')
world.template = template
camera = module('camera')
camera.raster = raster
policy = module('policy')
trial = module('trial')
trial.Audit.record = record
running = None


def reset(host, spec, task, wide, seed):
    global api, meta, running
    if running is not None:
        running.close()
    api, meta = host, json.loads(spec)
    calls.clear()
    lines.clear()
    events.clear()
    segments.clear()
    running = trial.trial(task, bool(wide), int(seed))
    return resume()


def resume():
    global active
    active = True
    try:
        try:
            kind, tick, data = next(running)
            at = -running.gi_frame.f_lineno
            if kind == 'command':
                at, data = data
            if kind != 'drain':
                emit(kind, at, data, tick)
        except StopIteration as done:
            r = done.value
            r['seed'] = str(r['seed'])
            emit('result', lines[-1], r, r['ticks'])
        return json.dumps(events, separators=(',', ':'), allow_nan=False)
    finally:
        active = False
        events.clear()
