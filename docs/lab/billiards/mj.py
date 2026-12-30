"""Bind the specific MuJoCo 4.2 calls used by the Python robot to WASM."""
import json
import math
from types import SimpleNamespace
import js
import numpy as np


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        m = cls()
        m.__dict__.update(json.loads(js.bill_model(xml)))
        for name in ('jnt_range', 'actuator_ctrlrange'):
            setattr(m, name, np.asarray(getattr(m, name)).reshape(-1, 2))
        m.dof_damping = np.asarray(m.dof_damping)
        m.geom_bodyid = np.asarray(m.geom_bodyid)
        m.bybody = [SimpleNamespace(id=i, name=name, geomadr=(m.body_geomadr[i],))
                    for i, name in enumerate(m.bodies)]
        m.bygeom = [SimpleNamespace(id=i, name=name) for i, name in enumerate(m.geoms)]
        return m

    def body(self, key):
        return self.bybody[self.bodies.index(key) if isinstance(key, str) else key]

    def geom(self, key):
        return self.bygeom[self.geoms.index(key) if isinstance(key, str) else key]


class MjData:
    """The release uses its scratch, impact and live data objects serially."""
    def __init__(self, m):
        self.m = m
        js.bill_reset()
        self.contact = SimpleNamespace()
        fields = dict(qpos=m.nq, qvel=m.nv, ctrl=m.nu, qfrc_bias=m.nv, qfrc_passive=m.nv,
                      qacc=m.nv, x=3*m.nv, y=3*m.nv, clock=1, pairs=512)
        self.buffer = np.zeros(sum(fields.values()))
        i = 0
        for name, n in fields.items():
            setattr(self, name, self.buffer[i:i+n])
            i += n
        self.qpos[:] = m.qpos0

    def body(self, name):
        i = self.m.body(name).id
        target = json.loads(js.bill_body(i))
        return SimpleNamespace(id=i, **{k: np.asarray(v) for k, v in target.items()})

    def sync(self, op):
        count = js.bill_command(op, self.buffer)
        self.time = self.clock[0]
        self.contact.geom = self.pairs[:2*count].reshape(-1, 2).astype(np.int32)


def mj_forward(m, d):
    d.sync("mj_forward")


def mj_fwdPosition(m, d):
    d.sync("mj_fwdPosition")


def mj_step(m, d):
    d.sync("mj_step")


def mj_kinematics(m, d):
    js.bill_command("mj_kinematics", d.buffer)


def mj_comPos(m, d):
    js.bill_command("mj_comPos")


def mj_comVel(m, d):
    js.bill_command("mj_comVel")


def mj_makeM(m, d):
    js.bill_command("mj_makeM")


def mj_mulM(m, d, dst, src):
    d.x[:m.nv] = src
    js.bill_command("mj_mulM", d.buffer)
    dst[:] = d.y[:m.nv]


def mj_rne(m, d, acc, out):
    assert not acc
    js.bill_command("mj_rne", d.buffer)
    out[:] = d.y[:m.nv]


def mj_jac(m, d, position, rotation, point, body):
    assert rotation is None
    d.x[:3] = point
    js.bill_command("mj_jac", d.buffer, int(body))
    position[:] = d.y.reshape(3, m.nv)


def mj_solveM(m, d, dst, src):
    d.x[:] = src.reshape(-1)
    js.bill_command("mj_solveM", d.buffer)
    dst[:] = d.y.reshape(3, m.nv)
