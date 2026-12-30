"""Python adapter for the exact 4,564-byte submission. No policy logic here."""
import ast
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import sys
from types import CodeType, ModuleType, SimpleNamespace
import zlib

import numpy as np


def inspect_source():
    # Read the one literal as data. Execute only the reviewed public .py file
    # recovered from it, never the decompression wrapper or an arbitrary blob.
    b = Path('/entry.py').read_bytes()
    if len(b) != 4564 or sha256(b).hexdigest() != '38b1fe2c193237d43d83450ffd201a3700e24610ddccc39b3db0831747c08ea7':
        raise ValueError('Wrong submission')
    tree = ast.parse(b)
    token = tree.body[1].value.args[0].args[0].func.value
    if type(token) is not ast.Constant or type(token.value) is not str:
        raise ValueError('Expected a single literal')
    blob = token.value.encode('latin-1')
    token.value = ''
    expected = ast.parse("""import zlib;exec(zlib.decompress("".encode('l1')))""")
    if ast.dump(tree) != ast.dump(expected):
        raise ValueError('Unknown policy wrapper')
    stream = zlib.decompressobj()
    raw = stream.decompress(blob, 10334)
    if not stream.eof or stream.unused_data or len(raw) != 10333 or sha256(raw).hexdigest() != '635e6acdc551639e3eaab64049ae140a4f3fb36fc7437bf3b7d26986935d4548':
        raise ValueError('Expected published minified_policy.py')
    return raw.decode('ascii')


# These four calls operate on a separate MuJoCo data object, the same way
# the original IK class does. Nothing here can see a verdict or disturbance.
class Model:
    def __init__(self, fields):
        self.nv = fields['nv']
        self.qpos0 = np.asarray(fields['qpos'])
        self.jnt_range = np.asarray(fields['limits']).reshape(-1, 2)
        self.ids = fields['bodies']

    def body(self, name):
        return SimpleNamespace(id=self.ids[name])


class MjData:
    def __init__(self, m):
        self.qpos = m.qpos0.copy()
        self.xpos = np.empty((max(m.ids.values()) + 1, 3))
        self.xmat = np.empty((len(self.xpos), 9))


def mj_kinematics(m, d):
    links = api.kin(*d.qpos).to_py()
    for i, name in enumerate(('Llink6', 'Rlink6')):
        idx = m.ids[name]
        d.xpos[idx] = links[12*i:12*i+3]
        d.xmat[idx] = links[12*i+3:12*i+12]


def mj_comPos(m, d):
    api.com()


def mj_jac(m, d, pos, rot, p, body):
    pair = np.frombuffer(api.jac(body, *p).to_py(), 'f8').reshape(6, m.nv)
    pos[:] = pair[:3]
    rot[:] = pair[3:]


def mju_mat2Quat(q, mat):
    q[:] = api.quat(*mat).to_py()


mj = sys.modules['mujoco'] = ModuleType('mujoco')
low_level = (mj_kinematics, mj_comPos, mj_jac, mju_mat2Quat)
for func in (*low_level, MjData):
    setattr(mj, func.__name__, func)
text = inspect_source()
module = {'__name__': 'policy'}
code = compile(text, '/minified_policy.py', 'exec')
exec(code, module)
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Five tasks')
codes = set()
visited, calls, events = [], [], []
active = False


@lru_cache(None)
def positions(c):
    return tuple(c.co_positions())


def where(frame, offset=None):
    # The minified source is ASCII, so byte offsets are also DOM offsets.
    c = frame.f_code
    n = frame.f_lasti if offset is None else offset
    row, end, a, b = positions(c)[n // 2]
    if row == end and a is not None and b is not None and b > a:
        return dict(line=row, span=(a, b))
    return dict(line=frame.f_lineno or c.co_firstlineno)


def emit(key, at, payload):
    events.append((key, at, payload, calls.copy(), s.phase, int(s.i), len(visited)))
    calls.clear()


def path(frame, leaf=None):
    stack = [leaf] if leaf else []
    while frame and frame.f_code in codes:
        if frame.f_code.co_name != 'step':  # Policy.step is already in Trial.tick
            stack.append(frame.f_code.co_qualname.replace('.<locals>.', '.'))
        frame = frame.f_back
    if stack:
        calls.append(' › '.join(reversed(stack)))


def enter(c, offset):
    if not active:
        return
    frame = sys._getframe(1)
    path(frame)
    name = c.co_qualname
    if c.co_name == 'step':
        p = frame.f_locals['p']
        focus = min(int(s.i), len(p)-1)
        emit('sense', dict(line=c.co_firstlineno), (focus, p[focus].tolist()))
    elif name == 'LettersPolicy.begin' and s.attempts:
        emit('revisit', where(frame.f_back), (s.i, s.attempts))
    elif name == 'EarbudPolicy.move':
        parent = frame.f_back
        loc = frame.f_locals
        if parent.f_locals.get('L') is loc['x']:
            emit('arc', where(parent), loc['x'].tolist())


def call(c, offset, func, arg):
    if not active:
        return
    if func is np.linalg.svd:
        path(sys._getframe(1), 'numpy.linalg.svd')
    elif func is np.linalg.solve:
        path(sys._getframe(1), 'numpy.linalg.solve')
    elif any(func is f for f in low_level):
        path(sys._getframe(1), func.__name__)


def line(c, number):
    if not active:
        return
    visited.append(number)
    if number == 58 and c.co_qualname == 'LettersPolicy.step':
        emit('drift', dict(line=number), (s.i, float(sys._getframe(1).f_locals['F'])))
    elif number == 134 and c.co_qualname == 'Cube.step':
        loc = sys._getframe(1).f_locals
        if 'D' in loc:  # the one-time path construction on the preceding line
            emit('path', dict(line=133), loc['D'].tolist())
    elif number == 137 and c.co_qualname == 'Cube.step' and not s.t:
        loc = sys._getframe(1).f_locals
        emit('turn', dict(line=136), (s.i, loc['O'], float(loc['F'][1, 5])))


def yielded(c, offset, value):
    if active and c.co_qualname in ('EarbudPolicy.move', 'EarbudPolicy.hold'):
        emit('yield', where(sys._getframe(1), offset), (float(value[0][0]), value[1]))


def returned(c, offset, value):
    if not active:
        return
    name = c.co_qualname
    at = where(sys._getframe(1), offset)
    if name == 'IK.solve':
        emit('solve', at, value.tolist())
    elif name == 'LettersPolicy.motion':
        emit('motion', at, (s.arm, s.phase, s.T))
    elif name == 'LettersPolicy.align':
        emit('align', at, s.goal_xyz.tolist())
    elif name == 'Marker.align':
        emit('align', at, value[0].tolist())
    elif name == 'Marker.plan':
        # The phase and segment duration have been set, even for a pure hold.
        emit('plan', at, (s.i, s.phase, s.n, s.k))
    elif c.co_name == 'step':
        emit('pd', at, (float(value[0]), float(value[7])))


def watch(node):
    e = monitor.events
    for c in node.co_consts:
        if isinstance(c, CodeType):
            if c.co_name != '__init__':
                codes.add(c)
                mask = e.PY_START | e.PY_RESUME | e.PY_RETURN | e.PY_YIELD | e.LINE
                if c.co_qualname in ('IK.solve', 'IK.fk', 'EarbudPolicy.run'):
                    mask |= e.CALL
                monitor.set_local_events(tool, c, mask)
            watch(c)


for event, handler in (('PY_START', enter), ('PY_RESUME', enter), ('CALL', call),
                       ('PY_RETURN', returned), ('PY_YIELD', yielded), ('LINE', line)):
    monitor.register_callback(tool, getattr(monitor.events, event), handler)
watch(code)


def reset(scene, binding):
    global api, s, qend, vend, pend
    name, bases, goals, fields = json.loads(scene)
    api = binding
    s = module['Policy'](name, bases, goals, Model(fields))
    n = len(goals)
    qend = 16 + 7*n + int(name == 'rubiks_turn')
    vend = qend + 16 + 6*n + int(name == 'rubiks_turn')
    pend = vend + 3*n
    return json.dumps(s.home.tolist())


def tick(view):
    global active
    obs = np.frombuffer(view.to_py(), dtype='f8')
    obs.flags.writeable = False
    events.clear()
    visited.clear()
    calls.clear()
    active = True
    try:
        ctrl = s.step(obs[:qend], obs[qend:vend], obs[vend:pend].reshape(-1, 3), obs[pend:].reshape(-1, 9))
    finally:
        active = False
    return json.dumps((events, visited, ctrl.tolist()), separators=(',', ':'), allow_nan=False)
