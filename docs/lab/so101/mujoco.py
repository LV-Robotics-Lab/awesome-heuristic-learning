"""Adapter from the simulation's small MuJoCo Python API to the 3.17.0 JS bindings.

This is a copy boundary between two Wasm heaps. Mutable NumPy arrays hold the inputs
used by upstream. Push edits before their first consumer and pull requested outputs.
No collision geometry, thresholds, dynamics, IK or controls are implemented here.
"""
from types import SimpleNamespace
import numpy as np
import so101_mj as host

__version__ = '3.17.0'


def read(raw, shape=None):
    array = np.asarray(raw.to_py()).copy()
    return array if shape is None else array.reshape(shape)


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        return cls(host.compile(xml))

    def __init__(self, model):
        self.raw = model
        self.nv = model.nv
        self.opt = model.opt
        self._cache = {}
        self._write = []
        for fields, width, mutable in (
                ('jnt_qposadr jnt_dofadr body_jntadr', 1, False),
                ('jnt_range', 2, False),
                ('dof_frictionloss body_mass actuator_ctrllimited actuator_forcelimited '
                 'cam_fovy geom_contype geom_conaffinity geom_condim', 1, True),
                ('geom_pos geom_size geom_friction cam_pos', 3, True),
                ('geom_quat', 4, False),
                ('geom_rgba cam_quat', 4, True),
                ('actuator_forcerange', 2, True),
                ('actuator_gainprm actuator_biasprm', 10, True)):
            for field in fields.split():
                value = read(getattr(model, field))
                if width != 1:
                    value = value.reshape(-1, width)
                setattr(self, field, value)
                if mutable:
                    self._write.append((field, value.ravel()))

    def flush(self, camera_only=False):
        for field, source in self._write:
            if not camera_only or field.startswith('cam_'):
                getattr(self.raw, field).assign(source)

    def ref(self, kind, name):
        k = (kind, name)
        t = self._cache.get(k)
        if t is not None:
            return t
        i = int(host.index(self.raw, kind, name))
        if i < 0:
            raise KeyError(k)
        t = SimpleNamespace(id=i)
        if kind == 'joint':
            t.dofadr = self.jnt_dofadr[i:i + 1]
        elif kind == 'body':
            t.jntadr = self.body_jntadr[i:i + 1]
        elif kind == 'actuator':
            t.gainprm, t.biasprm = self.actuator_gainprm[i], self.actuator_biasprm[i]
            t.forcelimited, t.forcerange = self.actuator_forcelimited[i:i + 1], self.actuator_forcerange[i]
        elif kind == 'geom':
            for field in ('size', 'friction', 'quat', 'pos', 'rgba'):
                setattr(t, field, getattr(self, 'geom_' + field)[i])
            for field in ('contype', 'conaffinity', 'condim'):
                setattr(t, field, getattr(self, 'geom_' + field)[i:i + 1])
        self._cache[k] = t
        return t

    def joint(self, name):
        return self.ref('joint', name)

    def body(self, name):
        return self.ref('body', name)

    def camera(self, name):
        return self.ref('camera', name)

    def geom(self, name):
        return self.ref('geom', name)

    def actuator(self, name):
        return self.ref('actuator', name)


class MjData:
    def __init__(self, model):
        model.flush()
        self.model = model
        self.raw = d = host.data(model.raw)
        self.qpos, self.qvel, self.ctrl = read(d.qpos), read(d.qvel), read(d.ctrl)
        self.qfrc_applied = read(d.qfrc_applied)
        self.xpos = np.empty((model.raw.nbody, 3))
        self.xmat = np.empty((model.raw.nbody, 9))
        self._xp, self._xm = self.xpos.ravel(), self.xmat.ravel()
        self.update()

    def update(self):
        self.raw.xpos.assign_to(self._xp)
        self.raw.xmat.assign_to(self._xm)

    @property
    def geom_xpos(self):
        return read(self.raw.geom_xpos, (-1, 3))

    @property
    def qfrc_bias(self):
        return read(self.raw.qfrc_bias)

    @property
    def time(self):
        return self.raw.time

    def body(self, name):
        i = self.model.body(name).id
        return SimpleNamespace(xpos=self.xpos[i], xmat=self.xmat[i])

    def geom(self, name):
        i = self.model.geom(name).id
        return SimpleNamespace(xmat=read(self.raw.geom_xmat, (-1, 9))[i])


def mj_kinematics(m, d):
    d.raw.qpos.assign(d.qpos)
    host.mj.mj_kinematics(m.raw, d.raw)
    d.update()


def mj_forward(m, d):
    m.flush()
    d.raw.qpos.assign(d.qpos)
    d.raw.qvel.assign(d.qvel)
    d.raw.ctrl.assign(d.ctrl)
    d.raw.qfrc_applied.assign(d.qfrc_applied)
    host.mj.mj_forward(m.raw, d.raw)
    d.update()


def mj_step(m, d):
    # The only changing model field within the upstream inner servo loop is
    # dry friction. Every state reset in this subset calls mj_forward above.
    m.raw.dof_frictionloss.assign(m.dof_frictionloss)
    d.raw.ctrl.assign(d.ctrl)
    host.mj.mj_step(m.raw, d.raw)
    d.raw.qpos.assign_to(d.qpos)
    d.raw.qvel.assign_to(d.qvel)
    d.update()


def mj_camlight(m, d):
    m.flush(camera_only=True)
    host.mj.mj_camlight(m.raw, d.raw)


def mj_comPos(m, d):
    host.mj.mj_comPos(m.raw, d.raw)


def mj_comVel(m, d):
    host.mj.mj_comVel(m.raw, d.raw)


def mj_jac(m, d, jp, jr, at, body):
    host.jac(m.raw, d.raw, *at, int(body))
    host.left.GetView().assign_to(jp.ravel())
    host.right.GetView().assign_to(jr.ravel())


def mj_rne(m, d, mode, out):
    host.mj.mj_rne(m.raw, d.raw, mode, host.force)
    host.force.GetView().assign_to(out)


def mju_mat2Quat(out, mat):
    host.matrix.GetView().assign(mat.ravel())
    host.mj.mju_mat2Quat(host.quat, host.matrix.GetView().slice())
    host.quat.GetView().assign_to(out)


def mju_quat2Mat(out, quat):
    host.quat.GetView().assign(quat.ravel())
    host.mj.mju_quat2Mat(host.matrix, host.quat.GetView().slice())
    host.matrix.GetView().assign_to(out)


class Renderer:
    _gl_context = None

    def __init__(self, model, height, width):
        assert (height, width) == (900, 1600)
        self.model = model

    def update_scene(self, data, camera):
        self.raw = host.capture(self.model.raw, data.raw, self.model.camera(camera).id)

    def render(self):
        return read(self.raw, (900, 1600, 3))

    def close(self):
        self.raw = None
