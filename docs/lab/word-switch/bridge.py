"""Bindings for the four MuJoCo calls used by physics.py, in a single worker."""
import concurrent.futures
import json
import sys
import types

import js
import numpy as np


# bench.run uses no subprocesses. Some Pyodide builds omit _multiprocessing.
try:
    from concurrent.futures import ProcessPoolExecutor
except ImportError:
    def unavailable(*args, **kwargs):
        raise RuntimeError("This worker runs individual episodes only")
    concurrent.futures.ProcessPoolExecutor = unavailable


class MjModel:
    @staticmethod
    def from_xml_string(xml):
        return json.loads(js.wordModel(xml))


class MjData:
    def __init__(self, m):
        nq, nv, nu = m
        self.buf = np.empty(nq + nv + nu, dtype=np.float64)
        self.qpos = self.buf[:nq]
        self.qvel = self.buf[nq:nq+nv]
        self.ctrl = self.buf[-nu:]
        self.time = js.wordAdvance(self.buf, -1)


def mj_step(m, d, nstep=1):
    d.time = js.wordAdvance(d.buf, nstep)


def mj_forward(m, d):
    d.time = js.wordAdvance(d.buf, 0)


mj = types.ModuleType("mujoco")
mj.MjModel, mj.MjData = MjModel, MjData
mj.mj_step, mj.mj_forward = mj_step, mj_forward
mj.__version__ = js.wordVersion
sys.modules["mujoco"] = mj
