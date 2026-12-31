"""Small binding from Gymnasium 1.4.0 to the site's single-model MuJoCo 3.3.0 WASM."""
from pathlib import Path
import sys
from types import SimpleNamespace
import xml.etree.ElementTree as ET

import numpy as np
import physical

XML = Path("/deps/gymnasium/envs/mujoco/assets/inverted_pendulum.xml")
listener = None


class MjModel:
    @staticmethod
    def from_xml_path(filename):
        if Path(filename) != XML:
            raise ValueError("Only the original inverted pendulum is supported")
        dt, low, high = physical.info().to_py()
        motor = ET.parse(XML).find("actuator/motor")
        gear = float(motor.attrib["gear"])
        if gear != 100 or motor.attrib["joint"] != "slider":
            raise ValueError("Unexpected transmission")
        return SimpleNamespace(nq=2, nv=2, nu=1, na=0, gear=gear,
                               opt=SimpleNamespace(timestep=float(dt)),
                               vis=SimpleNamespace(global_=SimpleNamespace(offwidth=0, offheight=0)),
                               actuator_ctrlrange=np.array([[low, high]]))


class MjData:
    def __init__(self, model):
        self.ctrl = np.zeros(model.nu)
        self.act = np.zeros(model.na)
        self.qpos = np.zeros(model.nq)
        self.qvel = np.zeros(model.nv)
        mj_resetData(model, self)

    def update(self, state):
        self.qpos[:], self.qvel[:] = state[:2], state[2:4]
        self.time, self.actuator = state[4], state[5]


def mj_resetData(model, data):
    data.ctrl.fill(0.)
    data.update(physical.reset().to_py())


def mj_forward(model, data):
    data.update(physical.forward(*data.qpos.tolist(), *data.qvel.tolist()).to_py())


def mj_step(model, data, nstep):
    for k in range(nstep):
        sample = physical.tick(float(data.ctrl[0])).to_py()
        data.update(sample)
        if listener is not None:
            listener(sys._getframe(), k + 1, [*sample, model.gear * data.actuator])


def mj_rnePostConstraint(model, data):
    # This binding has no cacc, cfrc_ext or cfrc_int outputs. Gymnasium requests
    # these extra diagnostics after mj_step. The task has no sensors and reads
    # only qpos and qvel. Native measurement checks those on both 20 ms ticks.
    return None


class NoRenderer:
    """All policy calls are headless. Rendering is an independent canvas view."""
    def __init__(self, *args):
        pass

    def close(self):
        pass
