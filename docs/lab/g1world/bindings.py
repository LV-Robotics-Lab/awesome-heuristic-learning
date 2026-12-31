"""The published controllers use three MjData objects. Preserve their identity."""
import json
import os
import sys
from types import ModuleType, SimpleNamespace as NS
import numpy as np
import g1engine as api

os.chdir('/task')
sys.path.insert(0, '/task')


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        m = cls()
        raw = json.loads(api.compile(xml))
        for key, value in raw.items():
            if key.endswith("_names"):
                names = [NS(id=j, name=v) for j, v in enumerate(value)]
                table = {o.name: o for o in names}
                def named(i, n=names, index=table):
                    return index[i] if isinstance(i, str) else n[i]
                setattr(m, key[:-6], named)
            elif isinstance(value, list):
                n = dict(actuator_forcerange=2, actuator_gainprm=10, actuator_biasprm=10,
                         actuator_trnid=2, jnt_range=2, geom_pos=3, geom_quat=4, geom_rgba=4,
                         mat_rgba=4, geom_size=3).get(key)
                a = np.asarray(value)
                setattr(m, key, a.reshape(-1, n) if n else a)
            else:
                setattr(m, key, value)
        m.opt = NS(timestep=m.dt)
        m.next_slot = 0
        return m


class Contacts:
    def __init__(self, raw):
        self.geom = raw[:, :2].astype(np.int32)
        self.pos = raw[:, 2:5]
        self.frame = raw[:, 5:8]
        self.force = raw[:, 8:14]
    def __len__(self):
        return len(self.geom)
    def __getitem__(self, i):
        return NS(pos=self.pos[i], frame=self.frame[i])


class MjData:
    def __init__(self, m):
        self.m = m
        self.i = m.next_slot
        assert 0 <= self.i <= 2
        m.next_slot += 1
        self.time = 0.
        self.qpos, self.qvel = m.qpos0.copy(), np.zeros(m.nv)
        self.xpos = np.zeros((m.nbody, 3))
        self.xmat = np.zeros((m.nbody, 9))
        self.xquat = np.zeros((m.nbody, 4))
        self.subtree_com = np.zeros_like(self.xpos)
        self.sensordata = np.zeros(m.nsensordata)
        self.ctrl = np.zeros(m.nu)
        self.actuator_force = np.zeros(m.nu)
        self.qfrc_applied = np.zeros(m.nv)
        self.qfrc_bias = np.zeros(m.nv)
        self.xfrc_applied = np.zeros((m.nbody, 6))
        if not self.i:
            self._raw = np.empty((4096, 14))
            self._c = None
    def body(self, name):
        return NS(xpos=self.xpos[self.m.body(name).id])
    def sensor(self, name):
        i = self.m.sensor(name).id
        a = self.m.sensor_adr[i]
        return NS(data=self.sensordata[a:a+self.m.sensor_dim[i]])
    @property
    def contact(self):
        if self._c is None:
            n = api.contacts(self._raw)
            self._c = Contacts(self._raw[:n])
        return self._c
    @property
    def ncon(self):
        return len(self.contact)


def mj_contactForce(m, d, i, a):
    a[:] = d.contact.force[i]


def mj_kinematics(m, d):
    api.fk(d.i, d.qpos, d.qvel, d.xpos, d.xmat, d.xquat)


def mj_comPos(m, d):
    api.com(d.i, d.subtree_com)


def mj_comVel(m, d):
    api.vel(d.i)


def mj_rne(m, d, flg_acc, out):
    assert flg_acc == 0
    api.rne(d.i, out)


def mj_jacBody(m, d, p, r, b):
    api.jac(d.i, p, r, None, int(b))


def mj_jac(m, d, p, r, point, b):
    api.jac(d.i, p, r, np.ascontiguousarray(point), int(b))


def integrate(m, d, kind, n):
    assert not d.i and m.opt.timestep == m.dt
    d.time = api.live(kind, n, d.qpos, d.qvel, d.ctrl, d.xpos, d.xmat, d.xquat,
                      d.subtree_com, d.sensordata, d.actuator_force,
                      d.qfrc_applied, d.xfrc_applied)
    d._c = None


def mj_step(m, d, nstep=1):
    integrate(m, d, 5, nstep)


def mj_forward(m, d):
    integrate(m, d, 4, 1)


mj = ModuleType("mujoco")
mj.__version__ = "3.3.2"
for n, f in list(globals().items()):
    if n.startswith(("mj_", "Mj")):
        setattr(mj, n, f)
sys.modules["mujoco"] = mj
