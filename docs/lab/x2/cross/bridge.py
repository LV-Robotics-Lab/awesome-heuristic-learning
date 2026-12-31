"""Synchronous subset of the MuJoCo Python bindings used by cbwbt's stream evaluator."""
import ctypes as ct
import json
from pathlib import Path
from types import SimpleNamespace
import weakref

import numpy as np
import x2_abi as abi

__version__ = '3.11.0'
CFG = json.loads(Path('/x2/model.json').read_bytes())
mjtGeom = SimpleNamespace(mjGEOM_CAPSULE=CFG['capsule'])
mjtJoint = SimpleNamespace(mjJNT_FREE=CFG['free'], mjJNT_HINGE=CFG['hinge'])
mjtObj = SimpleNamespace(mjOBJ_XBODY=2)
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
    opt = SimpleNamespace(timestep=.005)

    def __init__(self, addr=None):
        self._address = addr or abi.model()
        _models[self._address] = self
        for key, field in CFG['read'].items():
            setattr(self, key, np.asarray(field))
        nb, ng, nu = self.nbody, self.ngeom, self.nu
        layout(self, [
            ('body_mass', nb), ('body_inertia', (nb, 3)), ('body_ipos', (nb, 3)), ('geom_friction', (ng, 3)),
            ('actuator_gainprm', (nu, 10)), ('actuator_biasprm', (nu, 10)), ('actuator_forcerange', (nu, 2)),
            ('geom_quat', (ng, 4)), ('geom_pos', (ng, 3)), ('geom_solimp', (ng, 5)),
            ('dof_frictionloss', self.nv), ('body_subtreemass', nb), ('flags', (3, ng))])
        self.bits = np.zeros((3, ng), dtype=np.int32)
        self.geom_contype, self.geom_conaffinity, self.geom_sameframe = self.bits
        self.transfer(False)

    def transfer(self, push):
        if push:
            self.flags[:] = self.bits
        abi.fields(self._address, ptr(self.pool), self.pool.size, int(push))
        if not push:
            self.bits[:] = self.flags

    def __copy__(self):
        self.transfer(True)
        return MjModel(abi.copy(self._address))

    def __del__(self):
        abi.freeModel(self._address)

    def body(self, key):
        index = CFG['bodies'].index(key) if isinstance(key, str) else int(key)
        return SimpleNamespace(id=index, name=CFG['bodies'][index])

    def site(self, name):
        i = CFG['sites'].index(name)
        return SimpleNamespace(id=i, pos=self.site_pos[i])

    def geom(self, name):
        return SimpleNamespace(id=CFG['geoms'].index(name))


def mj_isSparse(m):
    # Checked by load() in world.c.
    return False


class MjData:
    def __init__(self, model):
        self._model = model
        model.transfer(True)
        self._address = abi.data(model._address)
        _data[self._address] = self
        nq, nv, nu, nb, ng, nj = model.nq, model.nv, model.nu, model.nbody, model.ngeom, model.njnt
        layout(self, [
            ('qpos', nq), ('qvel', nv), ('ctrl', nu), ('qacc_warmstart', nv), ('xpos', (nb, 3)),
            ('xquat', (nb, 4)), ('geom_xpos', (ng, 3)), ('actuator_force', nu),
            ('xaxis', (nj, 3)), ('xanchor', (nj, 3)), ('subtree_com', (nb, 3)),
            ('_warn', CFG['warnings']), ('_stat', 2)])
        self.warning = SimpleNamespace(number=self._warn)
        self._vel = np.empty((nb, 6))
        self.inputs = nq + 2*nv + nu
        self.transfer(False)

    def __del__(self):
        abi.freeData(self._address)

    def transfer(self, push):
        abi.state(self._address, ptr(self.pool), self.inputs if push else self.pool.size, int(push))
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


def mj_comPos(m, d):
    _op(5, m, d)


def mj_forward(m, d):
    _op(3, m, d)


def mj_step(m, d):
    _op(4, m, d)


def mj_objectVelocity(m, d, kind, i, result, local):
    assert kind == mjtObj.mjOBJ_XBODY and not local
    result[:] = d._vel[i]


def mju_quat2Mat(out, q):
    abi.quatMatrix(ptr(out), ptr(q))


def mju_mat2Quat(out, matrix):
    abi.matQuat(ptr(out), ptr(matrix))


def mju_mulQuat(out, a, b):
    abi.mulQuat(ptr(out), ptr(a), ptr(b))


def mj_differentiatePos(m, dv, dt, q, r):
    abi.difference(m._address, ptr(dv), dt, ptr(q), ptr(r))


def compiled(model, driven):
    """Expose the five functions looked up by Controller and Planner."""
    assert model.nv == CFG['shape'][1] and driven == CFG['driven']

    def call(op, m, d, *args):
        m, d = int(m), int(d)
        obj, state = _models[m], _data[d]
        obj.transfer(True)
        state.transfer(True)
        result = op(m, d, *args)
        obj.transfer(False)
        state.transfer(False)
        return result

    def f(m, d, robot, filt, rows, sent, tick, k, n):
        return call(abi.estimate, m, d, robot, ct.addressof(filt), rows, sent, tick, k, n)

    def run(m, d, *args):
        return call(abi.run, m, d, *args)

    def size(operation):
        def amount():
            return int(operation())
        return amount

    return SimpleNamespace(f=f, run=run, robot_size=size(abi.robotSize),
                           work_size=size(abi.workSize), filter_size=size(abi.filterSize))
