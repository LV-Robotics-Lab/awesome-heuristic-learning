"""Pass the exact model, controller arrays and contact queries to MuJoCo WASM."""
import concurrent.futures
import json
import sys
from types import ModuleType, SimpleNamespace

import js
import numpy as np


try:
    from concurrent.futures import ProcessPoolExecutor
except ImportError:
    def unavailable(*args, **kwargs):
        raise RuntimeError("Only single simulations are supported")
    concurrent.futures.ProcessPoolExecutor = unavailable


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        model = cls()
        model.xml = xml
        spec = json.loads(js.snowModel(xml))
        model.pair_friction = np.array(spec["friction"]).reshape(-1, 5)
        model.pair_geom1 = spec["g1"]
        model.pair_geom2 = spec["g2"]
        model.npair = len(model.pair_geom1)
        model.opt = SimpleNamespace(timestep=spec["dt"])
        model._geom = [SimpleNamespace(name=name, id=i) for i, name in enumerate(spec["geoms"])]
        model._body = {name: SimpleNamespace(name=name, id=i) for i, name in enumerate(spec["bodies"])}
        model.ngeom = len(model._geom)
        return model

    def geom(self, i):
        return self._geom[i]

    def body(self, name):
        return self._body[name]


class MjData:
    def __init__(self, m):
        # qpos | qvel | ctrl | xpos | xmat | ncon | (pair, position, wrench)*
        self.buf = np.zeros(846 + 128*11)
        self.qpos = self.buf[:43]
        self.qvel = self.buf[43:84]
        self.ctrl = self.buf[84:113]
        self.xpos = self.buf[113:296].reshape(61, 3)
        self.xmat = self.buf[296:845].reshape(61, 9)
        self._raw = self.buf[846:].reshape(-1, 11)
        self._contacts = [SimpleNamespace(pos=row[2:5]) for row in self._raw]
        self.time = js.snowReset(m.xml, m.pair_friction, self.buf)

    @property
    def contact(self):
        active = self._contacts[:int(self.buf[845])]
        for i, row in enumerate(active):
            row.geom = int(self._raw[i, 0]), int(self._raw[i, 1])
        return active


def mj_step(m, d, nstep=1):
    for _ in range(nstep):
        d.time = js.snowAdvance(d.buf, True)


def mj_forward(m, d):
    d.time = js.snowAdvance(d.buf, False)


def mj_contactForce(m, d, j, out):
    out[:] = d._raw[j, 5:11]


mj = ModuleType("mujoco")
mj.MjModel, mj.MjData = MjModel, MjData
mj.mj_step, mj.mj_forward, mj.mj_contactForce = mj_step, mj_forward, mj_contactForce
mj.__version__ = js.snowVersion
sys.modules["mujoco"] = mj
