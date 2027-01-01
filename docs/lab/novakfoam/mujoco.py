"""Only the subset of MuJoCo imported by the published sim_env and sim_world.

A strict MJCF digest selects the compiled model. One Python mj_step is one
2 ms physics step. The host groups ten consecutive steps at each 50 Hz
control, or 200 during initialization, with no intervening state reads.
"""
from hashlib import sha256
from types import SimpleNamespace as NS
import numpy as np
import foam_host as host

settings = None
mjtObj = NS(mjOBJ_BODY=1)
body = None

class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        got = sha256(xml.encode()).hexdigest()
        if got != settings['xml']:
            raise RuntimeError('MJCF differs from the pinned SO-101 scene '+got)
        return cls()

    def __init__(self):
        self.opt = NS(timestep=settings['dt'])
        self.names = settings['names']

def mj_name2id(model, kind, name):
    assert kind == mjtObj.mjOBJ_BODY
    return model.names.index(name)

class MjData:
    def __init__(self, model):
        global body
        self.buf = b = np.zeros(208, dtype=np.float64)
        self.ctrl = b[:6]
        self.qpos = b[6:40]
        self.xpos = b[40:82].reshape(14,3)
        self.xmat = b[82:].reshape(14,9)
        host.initial(self.qpos)
        self.next = 200
        self.pending = 0
        self.steps = 0
        body = self

def mj_step(model, d):
    d.pending += 1
    if d.pending == d.next:
        if d.next == 200:
            assert np.array_equal(d.ctrl, d.qpos[:6])
        host.evolve(d.buf, d.next)
        d.steps += d.next
        d.next = 10
        d.pending = 0

class Renderer:
    def __init__(self, m, height, width):
        assert (height, width) == (720,1280)
        self.image = np.empty((height, width, 3), dtype=np.uint8)

    def update_scene(self,d,camera):
        assert camera == 'top_cam' and d is body and not d.pending

    def render(self):
        host.photograph(self.image)
        return self.image

    def close(self):
        pass
