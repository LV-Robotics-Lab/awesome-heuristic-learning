"""Minimal Python bindings for the official MuJoCo 3.15.0 WebAssembly build."""
from types import SimpleNamespace
from functools import lru_cache
import numpy as np
import pa_engine as _mj


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        m = cls()
        m.handle, m.nq, m.nv, m.nu, m.nmocap = _mj.model(xml).to_py()
        return m

    @lru_cache(maxsize=64)
    def joint(self, key):
        i, q, v = _mj.joint(self.handle, key).to_py()
        return SimpleNamespace(id=i, qposadr=[q], dofadr=[v])

    @lru_cache(maxsize=64)
    def body(self, key):
        i, mocap = _mj.body(self.handle, key).to_py()
        return SimpleNamespace(id=i, mocapid=[mocap])


class MjData:
    def __init__(self, model):
        m = model
        self._buffer = np.empty(m.nq + m.nv + m.nu + m.nmocap * 3, dtype=np.float64)
        self.handle = _mj.allocate(m.handle, self._buffer)
        self.qpos = self._buffer[:m.nq]
        self.qvel = self._buffer[m.nq:m.nq+m.nv]
        self.ctrl = self._buffer[m.nq+m.nv:m.nq+m.nv+m.nu]
        self.mocap_pos = self._buffer[m.nq+m.nv+m.nu:].reshape(m.nmocap, 3)


def mj_forward(model, data):
    from probes import entered
    entered()
    _mj.run(model.handle, data.handle, data._buffer, 0)


def mj_step(model, data, nstep=1):
    from probes import entered
    entered(int(nstep))
    _mj.run(model.handle, data.handle, data._buffer, int(nstep))
