"""Connect the pinned Python controller and Foreloop recorder to MuJoCo WASM."""
import ast
import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace as Bag

from PIL import Image
import numpy as np
import letters_host as host


def array(values):
    return np.asarray(values.to_py())


# These accessors implement only the MuJoCo Python API used by the two
# original environment modules. All integration and contact resolution take
# place in the actual WASM model. Forward passes use the same live data.
class Contacts:
    def __init__(self, full):
        self.values = array(host.pairs(full)).reshape(-1, 10 if full else 2)
        self.geom = self.values[:, :2].astype(np.int32)

    def __getitem__(self, i):
        item = self.values[i]
        a, b = self.geom[i]
        return Bag(geom1=a, geom2=b, efc_address=int(item[2]), dist=item[3],
                   pos=item[4:7], frame=item[7:10])

    def __len__(self):
        return len(self.geom)


class Data:
    def __init__(self, m):
        self.xfrc_applied = np.zeros((m.nbody, 6))
        self.reset()

    def reset(self):
        host.reset()
        self.xfrc_applied.fill(0)
        self.refresh()
        self.ctrl = array(host.copy('ctrl'))
        self.ramp_index = 0

    def refresh(self):
        self.qpos = array(host.copy('qpos'))
        self.qvel = array(host.copy('qvel'))
        self.site_xpos = array(host.copy('site_xpos')).reshape(-1, 3)

    @property
    def warning(self):
        return Bag(number=np.array([int(host.warning())]))


def model(path):
    if path != '/assets/letters.xml':
        raise ValueError(path)
    fields = json.loads(host.meta)
    bodies = fields.pop('bodies')
    geoms = fields.pop('geoms')
    for key in ('body_mass', 'geom_bodyid', 'geom_contype'):
        fields[key] = np.asarray(fields[key])
    fields['geom_rgba'] = np.asarray(fields['geom_rgba'], dtype='f').reshape(-1, 4)
    return Bag(**fields, body=lambda name: Bag(id=bodies.index(name)),
               geom=lambda key: Bag(id=geoms.index(key)) if isinstance(key, str) else Bag(name=geoms[key]))


def forward(m, d):
    host.forward(d.qpos, d.ctrl, d.xfrc_applied, m.geom_rgba)
    d.refresh()


def physics(m, d, nstep):
    if nstep not in (36, 4):
        raise ValueError(nstep)
    host.integrate(d.ctrl, d.xfrc_applied, nstep)
    if nstep == 36:
        d.refresh()
        return
    d.ramp_index = (d.ramp_index + 1) % 6
    d.contact = Contacts(d.ramp_index == 0)
    if d.ramp_index == 0:
        d.refresh()


binding = ModuleType('mujoco')
binding.MjModel = Bag(from_xml_path=model)
binding.MjData = Data
binding.mj_resetData = lambda m, d: d.reset()
binding.mj_forward = forward
binding.mj_step = physics
sys.modules['mujoco'] = binding
sys.path.insert(0, '/')
from simulation import letters, piper

# Only these two checked classes can be selected. Both execute policy.py.
# The formatted source has an identical AST and supplies line numbers.
compact = Path('/policy.py').read_bytes()
pretty = Path('/readable.py').read_bytes()
tree = ast.parse(compact)
formatted = ast.parse(pretty)
assert len(compact) == 1746 and ast.dump(tree) == ast.dump(formatted)
locations = {}
for a, b in zip(ast.walk(tree), ast.walk(formatted), strict=True):
    if isinstance(a, ast.stmt) and b.lineno >= 26:
        a.trace_line = b.lineno
        end = a.end_col_offset
        if isinstance(a, (ast.If, ast.For)):
            end = a.body[0].col_offset if a.body[0].lineno == a.lineno else len(compact.splitlines()[a.lineno-1])
        locations[b.lineno] = [a.lineno, [a.col_offset, end]]


def suspend(n):
    # Insert a pause only after a completed assignment, a loop dispatch or
    # a condition. send() returns the same predicate to its original branch.
    label = ast.Constant(n.trace_line)
    if isinstance(n, ast.If):
        n.test = ast.copy_location(ast.Yield(ast.Tuple([label, n.test], ast.Load())), n.test)
        n.body = sequence(n.body)
        return [n]
    if isinstance(n, ast.Return):
        return [n]
    pause = ast.copy_location(ast.Expr(ast.Yield(label)), n)
    if isinstance(n, ast.For):
        n.body = [pause, *sequence(n.body)]
        return [n]
    if isinstance(n, ast.Continue):
        return [pause, n]
    assert isinstance(n, (ast.Assign, ast.AugAssign))
    return [n, pause]


def sequence(rows):
    return [op for node in rows for op in suspend(node)]


def compile_policy(code):
    scope = {'__name__': 'policy'}
    exec(compile(code, '/policy.py', 'exec'), scope)
    return scope


plain = compile_policy(compact)
method = next(n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == '__call__')
method.body = sequence(method.body)
traced = compile_policy(ast.fix_missing_locations(tree))

# Record real CPython calls, including nested NumPy and math dispatch.
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'JEPA letters')
names, visits = {}, []
calls = {id(getattr(np, k)): 'np.' + k for k in ['minimum', 'maximum', 'repeat', 'exp', 'clip', 'angle', 'where', 'arange', 'array']}
calls.update({id(plain[k]): k for k in ['atan2', 'acos', 'sin', 'cos']})


def report(frame, trail):
    while frame and frame.f_code in names:
        trail.append(names[frame.f_code])
        frame = frame.f_back
    if trail:
        host.enter(' › '.join(reversed(trail)))


def enter(code, offset):
    report(sys._getframe(1), [])


def checkpoint(code, number):
    visits.append(number)
    if number in (14, 26, 27):
        frame = sys._getframe(1).f_locals
        i = frame['i']
        if number == 14:
            z = frame['c']
            estimates[i] = [float(z.real), float(z.imag), float(frame['a']), float(frame['n'])]
        else:
            # At the collision check the arm will wait unless the following
            # assignment block is entered. k on entry is the current move,
            # whereas s.k after the call points to the next move.
            moves[i] = [int(frame['j']), int(frame['k']) if number == 27 else -1]


def invoke(code, offset, target, arg):
    name = calls.get(id(target))
    if name is None and getattr(target, '__name__', '') in ('sum', 'reshape', 'transpose', 'astype'):
        name = 'ndarray.' + target.__name__
    if name:
        report(sys._getframe(1), [name])


def track(fn, live=False, name=None):
    node = fn.__code__
    names[node] = name or node.co_qualname
    events = monitor.events.PY_START | monitor.events.PY_RESUME
    if live:
        events |= monitor.events.LINE | monitor.events.CALL
    monitor.set_local_events(tool, node, events)


monitor.register_callback(tool, monitor.events.PY_START, enter)
monitor.register_callback(tool, monitor.events.PY_RESUME, enter)
monitor.register_callback(tool, monitor.events.LINE, checkpoint)
monitor.register_callback(tool, monitor.events.CALL, invoke)
for scope in (plain, traced):
    track(scope['Policy'].__call__, True)
    track(scope['E'], True, 'E')
for fn in (letters.Record.step, letters.Record.before, letters.Record.event, letters.contacts,
           piper.Piper.step_joint, piper.Piper.targets, piper.Piper.contact, physics,
           letters.summarize, letters.Record.archive, letters.score, letters.evidence, letters.table,
           letters.regions, letters.first0, piper.Piper.check):
    track(fn, name='mj_step' if fn is physics else None)

bench = letters.Bench()
tag = 'JEPA'


def pack(obj):
    return json.dumps(obj, allow_nan=False, separators=(',', ':'), default=lambda x: x.item())


def reset(seed, mode, detail):
    global record, policy, stream, reply, chunk, previous, images, moves, estimates
    moves = [None, None]
    estimates = [None] * 4
    record = letters.Record(bench, bench.scene(seed), mode, 800)
    policy = (traced if detail else plain)['Policy']()
    stream = reply = chunk = images = None
    previous = bench.initial.reshape(14).astype('f')
    visits.clear()
    return pack(previous.tolist())


def resize(raw):
    global images
    pixels = array(raw).reshape(3, 240, 320, 3)
    # The renderer just called mj_forward on the live data.
    bench.d.refresh()
    images = np.stack([np.asarray(Image.fromarray(v).resize((224, 224), Image.Resampling.BILINEAR))
                       for v in pixels])
    return images


def point(z):
    return f'{z.real*1000:+.1f}, {z.imag*1000:+.1f} mm'


def reading(line, v, predicate):
    i = v.get('i', 0)
    if predicate is not None:
        return ('JEPA'[i] if line == 39 else 'LR'[i]) + ' · ' + str(bool(predicate))
    if line == 26:
        return '2 × 7'
    if line == 27:
        return f"{policy.h[0,0]:+.3f} · {policy.h[1,0]:+.3f}"
    if line == 28:
        return '224 × 224'
    if line in (29, 30):
        return '[]'
    if line < 43:
        label = tag[i] + ' · '
        if line == 31:
            return label + str(i)
        if line == 32:
            return label + f"{v['w'].max():.3f}"
        if line in (33, 38):
            return label + f"{(v['n'] if line == 33 else policy.n[i]):.1f}"
        if line == 35:
            return label + f"{np.degrees(v['a']):+.2f}°"
        if line == 42:
            return label + str(bool(v['D'][-1]))
        return label + point(v['c'])
    if line == 43:
        return '16 × 2 × 7'
    arm = 'LR'[i] + ' · '
    if line == 44:
        return arm + str(i)
    if line in (45, 50, 52):
        return arm + 'k = ' + str(v['k'])
    if line in (46, 48, 62):
        return arm + tag[v['j']]
    if line in (53, 55):
        return arm + point(v['G'][0])
    if line == 56:
        return arm + point(v['P'])
    if line in (57, 58, 61):
        return arm + point(v['p'])
    if line == 60:
        return arm + 'continue'
    if line == 63:
        return arm + 'k = ' + str(policy.k[i])
    if line == 64:
        return arm + str(bool(v['l']))
    if line in (65, 67):
        return arm + f"{v['z' if line == 65 else 'd'] * 1000:.1f} mm"
    if line == 66:
        return arm + point(v['x'])
    if line in (68, 69, 70):
        return arm + f"{v[{68:'b',69:'f',70:'y'}[line]]:.4f} rad"
    if line == 71:
        return arm + f"{v['f'][-1]*70:.1f} mm"
    if line in (72, 73):
        return arm + f"{v['y'][0,0]:.4f}"
    if line == 74:
        return arm + f"{v['R'][-1,i,6]*70:.1f} mm"
    raise RuntimeError(line)


def resume(detail):
    global stream, reply, chunk
    visits.clear()
    if detail:
        if stream is None:
            stream = policy(images, previous)
            reply = None
        try:
            result = stream.send(reply)
        except StopIteration as end:
            chunk = end.value
            stream = None
        else:
            line, reply = result if isinstance(result, tuple) else (result, None)
            loc = stream.gi_frame.f_locals
            value = reading(line, loc, reply)
            return pack([line, value, visits, *locations[line], moves, estimates])
    else:
        chunk = policy(images, previous)
    if chunk.shape != (16, 14) or chunk.dtype != np.float32 or not np.isfinite(chunk).all():
        raise RuntimeError('Expected 16 commands, each with 14 finite float32 targets')
    return pack([75, chunk.tolist(), visits, *locations[75], moves, estimates])


def step():
    k = record.t
    record.step(chunk[k % 16].reshape(2, 7))
    return pack([record.t, record.applied[k].tolist(), record.raw[k].tolist(), record.lag[k].tolist(),
                 [[e['t'], e['event'], e.get('treatment', '')] for e in record.hooks],
                 bench.floor, bench.clash])


def remember():
    global previous
    assert record.t % 16 == 0
    previous = chunk[15].copy()
    return pack(previous.tolist())


def score():
    assert record.t == 800
    bench.check()
    result = letters.summarize(record)
    result['events'] = json.loads(result['events'])
    return pack(result)
