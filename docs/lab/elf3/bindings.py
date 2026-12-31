"""The subset of the MuJoCo Python API used by the pinned ELF3 scoring runs."""
import copy
import json
from pathlib import Path
from types import SimpleNamespace as Record

import numpy as np
import elf_mj as _engine

__version__ = "3.11.0"
mjtIntegrator = Record(mjINT_EULER=0)
mjtDisableBit = Record(mjDSBL_MIDPHASE=16384)
mjtSameFrame = Record(mjSAMEFRAME_NONE=0)
mjtCone = Record(mjCONE_PYRAMIDAL=0)


def _ptr(a):
    assert a.flags.c_contiguous and a.dtype == np.float64
    return a.ctypes.data


class MjModel:
    @classmethod
    def from_xml_path(cls, path):
        if Path(path).name != "elf3_flat.xml":
            raise ValueError("Unexpected model")
        return cls()

    def __init__(self):
        cfg = json.loads(_engine.layout())
        self.opt = Record(**cfg.pop("opt"))
        self.__dict__.update(cfg)
        dimensions = {
            "jnt_range": 2, "actuator_trnid": 2, "actuator_gear": 6, "actuator_ctrlrange": 2,
            "jnt_actfrcrange": 2, "body_mass": 1, "body_ipos": 3, "body_inertia": 3,
            "geom_bodyid": 1, "geom_friction": 3, "geom_priority": 1, "geom_size": 3,
            "geom_sameframe": 1, "geom_pos": 3, "geom_quat": 4, "dof_damping": 1,
            "dof_frictionloss": 1, "jnt_limited": 1, "jnt_actfrclimited": 1,
            "actuator_ctrllimited": 1,
        }
        for key, width in dimensions.items():
            dtype = (int if key in ("geom_priority", "geom_bodyid", "actuator_trnid", "geom_sameframe")
                     else bool if key.endswith("limited") else float)
            x = np.array(cfg[key], dtype=dtype)
            setattr(self, key, x if width == 1 else x.reshape((-1, width)))

    def __copy__(self):
        # Keep template() immutable between trials.
        return copy.deepcopy(self)

    def joint(self, i):
        return Record(id=i, name=self.joints[i])

    def body(self, name):
        return Record(id=self.bodies.index(name), name=name)

    def geom(self, key):
        i = self.geoms.index(key) if isinstance(key, str) else int(key)
        return Record(id=i, name=self.geoms[i], priority=self.geom_priority[i:i+1],
                      friction=self.geom_friction[i])


class Contacts:
    def __init__(self):
        self.buffer = np.empty((256, 2), dtype=np.int32)
        self.n = 0

    @property
    def geom(self):
        return self.buffer[:self.n]

    def __iter__(self):
        for index, geom in enumerate(self.geom):
            position, frame = json.loads(_engine.contact(index))
            yield Record(geom=geom, pos=np.array(position), frame=np.array(frame))


class MjData:
    def __init__(self, m):
        self.model = m
        self.contact = Contacts()
        shapes = dict(qpos=m.nq, qvel=m.nv, ctrl=m.nu, sensordata=sum(m.sensor_dim),
                      geom_xpos=(m.ngeom, 3), geom_xmat=(m.ngeom, 9),
                      xpos=(m.nbody, 3), xmat=(m.nbody, 9),
                      xfrc_applied=(m.nbody, 6), cfrc_ext=(m.nbody, 6))
        addresses = {"contact": self.contact.buffer.ctypes.data, "mu": _ptr(m.geom_friction)}
        for k, shape in shapes.items():
            x = np.zeros(shape, dtype=np.float64)
            setattr(self, k, x)
            addresses[k] = _ptr(x)
        _engine.bind(json.dumps(addresses))

    def sensor(self, key):
        i = self.model.sensors.index(key)
        a = self.model.sensor_adr[i]
        return Record(data=self.sensordata[a:a+self.model.sensor_dim[i]])


def mj_setConst(m, d):
    fields = ("body_mass", "body_inertia", "body_ipos", "geom_quat", "geom_friction",
              "geom_pos", "geom_sameframe", "dof_damping", "dof_frictionloss",
              "actuator_ctrlrange", "jnt_actfrcrange")
    cfg = {k: getattr(m, k).ravel().tolist() for k in fields}
    _engine.config(json.dumps(dict(cfg, disableflags=m.opt.disableflags, timestep=m.opt.timestep)))


def mj_resetData(m, d):
    _engine.reset()


def mj_forward(m, d):
    d.contact.n = _engine.forward()


def mj_step1(m, d):
    d.contact.n = _engine.before()


def mj_step2(m, d):
    _engine.after()


def mju_euler2Quat(result, angles, order):
    _engine.angles(_ptr(result), _ptr(angles), order)


def mju_mulQuat(result, a, b):
    _engine.product(_ptr(result), _ptr(a), _ptr(b))


def mj_contactForce(m, d, index, wrench):
    _engine.force(index, _ptr(wrench))


def mj_rnePostConstraint(m, d):
    _engine.external()
