"""Synchronous subset of the MuJoCo Python bindings used by cbwbt's stream evaluator."""
import ctypes as ct
import json
from pathlib import Path
import types
from types import SimpleNamespace
import weakref

import numpy as np
import x2_abi as abi

__version__ = '3.11.0'
CFG = json.loads(Path('/x2/model.json').read_bytes())
mjtObj = SimpleNamespace(mjOBJ_XBODY=2)
mjtCone = SimpleNamespace(mjCONE_PYRAMIDAL=0)
mjtWarning = SimpleNamespace(mjWARN_BADQACC=CFG['bad'])
_models = weakref.WeakValueDictionary()
_data = weakref.WeakValueDictionary()


def ptr(a):
    if not a.flags.c_contiguous or a.dtype != float:
        raise TypeError('Expected dense double buffer')
    return a.ctypes.data


def layout(obj, fields):
    obj.pool = np.empty(sum(int(np.prod(shape)) for name, shape in fields))
    start = 0
    for name, shape in fields:
        end = start + int(np.prod(shape))
        setattr(obj, name, obj.pool[start:end].reshape(shape))
        start = end


class MjModel:
    nq, nv, nu, na, njnt, nbody, nsite, nflex, ngeom = CFG['shape']
    signature = CFG["signature"]
    opt = SimpleNamespace(timestep=.005, cone=CFG['cone'])

    def __init__(self, addr=None):
        self._address = addr or abi.model()
        _models[self._address] = self
        for key in ('geom_priority', 'geom_bodyid', 'geom_contype', 'geom_conaffinity', 'geom_size',
                    'body_geomadr', 'jnt_range'):
            setattr(self, key, np.asarray(CFG[key]))
        layout(self, [
            ('body_mass', 33), ('body_inertia', (33, 3)), ('body_ipos', (33, 3)), ('geom_friction', (32, 3)),
            ('actuator_gainprm', (31, 10)), ('actuator_biasprm', (31, 10)), ('actuator_forcerange', (31, 2)),
            ('dof_frictionloss', 37), ('geom_quat', (32, 4)), ('geom_pos', (32, 3)), ('geom_sameframe', 32)])
        self.transfer(False)

    def transfer(self, push):
        abi.fields(self._address, ptr(self.pool), self.pool.size, int(push))

    def __copy__(self):
        self.transfer(True)
        return MjModel(abi.copy(self._address))

    def __del__(self):
        abi.freeModel(self._address)

    def body(self, key):
        index = CFG['bodies'].index(key) if isinstance(key, str) else int(key)
        return SimpleNamespace(id=index, name=CFG['bodies'][index])

    def geom(self, name):
        assert name == 'floor'
        return SimpleNamespace(id=CFG['floor'])

    def site(self, name):
        assert name == 'imu'
        return SimpleNamespace(pos=np.array(CFG['imu']))


def mj_isSparse(m):
    # Checked by load() in world.c.
    return False


class MjData:
    def __init__(self, model):
        self.model = self._model = model
        model.transfer(True)
        self._address = abi.data(model._address)
        _data[self._address] = self
        layout(self, [
            ('qpos', 38), ('qvel', 37), ('ctrl', 31), ('qacc_warmstart', 37), ('xpos', (33, 3)),
            ('xquat', (33, 4)), ('geom_xpos', (32, 3)), ('actuator_force', 31),
            ('_warn', CFG['warnings']), ('_stat', 2)])
        self.warning = SimpleNamespace(number=self._warn)
        self._vel = np.empty((33, 6))
        self.transfer(False)

    def __del__(self):
        abi.freeData(self._address)

    def transfer(self, push):
        abi.state(self._address, ptr(self.pool), 143 if push else self.pool.size, int(push))
        self.time, self.ncon = self._stat

    def body(self, key):
        return SimpleNamespace(xpos=self.xpos[self._model.body(key).id])


def _op(code, model, data):
    assert data._model is model
    model.transfer(True)
    if code:
        data.transfer(True)
    abi.op(code, model._address, data._address)
    data.transfer(False)
    if code == 3:
        abi.velocities(model._address, data._address, ptr(data._vel))


def mj_resetData(m, d):
    _op(0, m, d)


def mj_setConst(m, d):
    _op(1, m, d)
    m.transfer(False)


def mj_kinematics(m, d):
    _op(2, m, d)


def mj_forward(m, d):
    _op(3, m, d)


def mj_step(m, d):
    _op(4, m, d)


def mj_objectVelocity(m, d, kind, i, result, local):
    assert kind == mjtObj.mjOBJ_XBODY and not local
    result[:] = d._vel[i]


def mju_quat2Mat(out, q):
    abi.quatMatrix(ptr(out), ptr(q))


def mju_mulQuat(out, a, b):
    abi.mulQuat(ptr(out), ptr(a), ptr(b))


def mju_mat2Quat(out, r):
    abi.matrixQuat(ptr(out), ptr(r))


def drive(fixed, *args):
    """The solver owns both shadow plants. The evaluator never sends the true state to either."""
    m, d, a, b, work, filt, motor = fixed
    if args[-3] == 0:
        _data[d].transfer(True)
    status = abi.drive(m, d, a, b, work, filt, motor, *args)
    _data[d].transfer(False)
    _data[b].transfer(False)
    return status
