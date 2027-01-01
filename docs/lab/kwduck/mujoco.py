"""The subset of the MuJoCo 4.1 Python interface used by this experiment.

Loads the original scene, converts the author's MjSpec edits to MJCF attributes
and calls the matching WebAssembly engine. No dynamics are integrated in Python.
"""
import json
from pathlib import Path
from types import SimpleNamespace as NS
import xml.etree.ElementTree as ET
import numpy as np
import kwmj

__version__ = kwmj.version
mjtConstraint = NS(mjCNSTR_FRICTION_DOF=NS(value=kwmj.frictionId))
mjtGeom = NS(mjGEOM_BOX="box")


def mj_versionString():
    return kwmj.version


class Motor(NS):
    def set_to_motor(self):
        self.xml.tag = "motor"


def attr(node, key, value):
    if isinstance(value, bool):
        value = str(value).lower()
    elif not isinstance(value, str):
        value = " ".join(str(float(x)) for x in np.asarray(value).ravel())
    node.set(key, value)


class MjSpec:
    @classmethod
    def from_file(cls, file):
        spec = cls()
        scene = spec.scene = ET.parse(file).getroot()
        robot = spec.robot = ET.parse(Path(file).with_name("robot_allcollisions.xml")).getroot()
        spec.worldbody = spec
        spec.geoms = {g.get("name"): NS(xml=g) for g in scene.findall("./worldbody/geom")}
        spec.joints = [NS(xml=e, name=e.get("name")) for e in robot.findall("./worldbody//joint")]
        spec.actuators = [Motor(xml=e, name=e.get("name"), target=e.get("joint"))
                          for e in robot.findall("./actuator/position")]
        assert len(spec.joints) == len(spec.actuators) == 15
        return spec

    def geom(self, name):
        return self.geoms[name]

    def add_geom(self, name, **fields):
        e = ET.SubElement(self.scene.find("worldbody"), "geom", name=name)
        self.geoms[name] = NS(xml=e, **fields)

    def compile(self):
        for g in self.geoms.values():
            for k in ("pos", "size", "type"):
                if hasattr(g, k):
                    attr(g.xml, k, getattr(g, k))
        for a in self.actuators:
            assert a.xml.tag == "motor"
            for k in ("forcerange", "forcelimited", "ctrllimited", "gear"):
                attr(a.xml, k, getattr(a, k))
        for j in self.joints:
            if np.any(j.damping):
                raise ValueError("Expected zero polynomial damping")
            attr(j.xml, "damping", 0)
            for k in ("frictionloss", "solref_friction", "solimp_friction"):
                attr(j.xml, k.replace("_", ""), getattr(j, k))
        spec = [ET.tostring(xml, encoding="unicode") for xml in (self.scene, self.robot)]
        return MjModel(json.loads(kwmj.compile(*spec)))


class MjModel:
    def __init__(self, spec):
        self.id = spec["id"]
        self.nv = 21
        self.opt = NS(timestep=spec["timestep"])
        self.labels = spec["labels"]
        self.block = np.zeros(spec["count"], np.float64)
        self.buf = {key: self.block[at:at+spec["size"][key]]
                    for key, at in spec["offsets"].items()}
        width = dict(body_inertia=3, body_ipos=3, jnt_range=2, geom_solref=2,
                     geom_solimp=5, geom_friction=3)
        for k, initial in spec["initial"].items():
            self.buf[k][:] = initial
            setattr(self, k, self.buf[k].reshape(-1, width[k]) if k in width else self.buf[k])
        for k, values in spec["fixed"].items():
            setattr(self, k, np.asarray(values, dtype=int))
        self.actuator_trnid = self.actuator_trnid.reshape(-1, 2)

    def geom(self, name):
        idx = self.labels["geom"].index(name)
        return NS(id=idx, priority=self.geom_priority[idx:idx+1],
                  solref=self.geom_solref[idx], solimp=self.geom_solimp[idx],
                  friction=self.geom_friction[idx])

    def actuator(self, name):
        idx = self.labels["actuator"].index(name)
        return NS(id=idx, trnid=self.actuator_trnid[idx])

    def body(self, name):
        return NS(id=self.labels["body"].index(name))

    def key(self, name):
        return NS(id=self.labels["key"].index(name))

    def site(self, name):
        return NS(id=self.labels["site"].index(name))


class Contacts:
    def __init__(self, buf):
        self.count = buf["ncon"]
        self.data = buf["contact"].reshape(-1, 6)

    @property
    def geom(self):
        return self.data[:int(self.count[0]), :2].astype(int)

    def __iter__(self):
        for row in self.data[:int(self.count[0])]:
            yield NS(geom=(int(row[0]), int(row[1])), dist=row[2], pos=row[3:])


class MjData:
    def __init__(self, m):
        self.buf = m.buf
        self.contact = Contacts(self.buf)
        for k in ("qpos", "qvel", "ctrl", "qfrc_bias", "qfrc_constraint", "qfrc_actuator"):
            setattr(self, k, self.buf[k])
        self.site_xpos = self.buf["site_xpos"].reshape(-1, 3)

    @property
    def time(self):
        return float(self.buf["time"][0])

    @property
    def efc_id(self):
        return self.buf["efc_id"][:int(self.buf["nefc"][0])]

    @property
    def efc_type(self):
        return self.buf["efc_type"][:int(self.buf["nefc"][0])]

    @property
    def efc_force(self):
        return self.buf["efc_force"][:int(self.buf["nefc"][0])]


def mj_setConst(m, d):
    m.buf["arg"][0] = m.opt.timestep
    kwmj.call(m.id, "constants", m.block)


def mj_resetDataKeyframe(m, d, key):
    kwmj.call(m.id, "reset", m.block, key)


def mj_forward(m, d):
    kwmj.call(m.id, "forward", m.block)


def mj_step(m, d):
    kwmj.call(m.id, "step", m.block)


def mj_jac(m, d, jac, rot, pt, body):
    assert rot is None
    m.buf["point"][:] = pt
    kwmj.call(m.id, "jac", m.block, int(body))
    jac.flat[:] = m.buf["jac"]


def _rotation(kind, result, q, p=None, scale=1.0):
    # Only these buffer slices are used. Rotations never alter the engine state.
    block = _matrix_scratch
    block[0:4] = q
    if p is not None:
        block[4:4+len(p)] = p
    block[8] = scale
    kwmj.rotate(kind, block)
    result[:] = block[9:9+len(result)]


_matrix_scratch = np.zeros(18)


def mju_normalize4(q):
    _rotation("normalize", q, q)


def mju_quatIntegrate(q, omega, scale):
    _rotation("integrate", q, q, omega, scale)


def mju_mulQuat(result, a, b):
    _rotation("multiply", result, a, b)


def mju_quat2Mat(result, q):
    _rotation("matrix", result, q)
