"""MuJoCo 3.15 binding for the calls in the frozen P+A run_episode."""
from hashlib import sha256
from types import SimpleNamespace as NS
import re
from math import ulp
import numpy as np
import foam_host as host

settings = body = None


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        # Native asin and multiply-add rounding can shift decimal ref and
        # density values by one ulp. Accept only that tolerance and then
        # verify the complete XML against the native model digest.
        seq=iter(settings['numbers'])
        def exact(match):
            expected=next(seq)
            if abs(float(match[2])-float(expected))>ulp(float(expected)):
                raise RuntimeError('Scene constant differs by more than one ulp')
            return match[1]+expected+'"'
        xml=re.sub(r'((?:density|ref)=")(-?[\d.]+)"',exact,xml)
        got = sha256(xml.encode()).hexdigest()
        if got != settings['xml']:
            raise RuntimeError('P+A MJCF differs from the verified scene '+got)
        return cls()

    def __init__(self):
        self.opt = NS(timestep=settings['dt'])
        self.names = settings['names']
        self.actuator_forcerange = np.asarray(settings['limits'],dtype=float)
        # The compiled model already includes build()'s final friction change.
        # Present pre-adjustment values and check the Python result before use.
        self.dof_frictionloss = np.array(settings['friction'])
        self.dof_frictionloss[:5] /= settings['stick']


class MjData:
    def __init__(self, model):
        global body
        assert np.allclose(model.dof_frictionloss,settings['friction'],rtol=1e-14,atol=0)
        self.buf = b = np.zeros(155, dtype=np.float64)
        self.ctrl = b[:6]
        self.qpos = b[6:26]
        self.xpos = b[26:56].reshape(10,3)
        self.xmat = b[56:146].reshape(10,9)
        self.actuator_force = b[146:152]
        self.bodies = {k:NS(xpos=self.xpos[i],xmat=self.xmat[i]) for i,k in enumerate(model.names)}
        self.steps = 0
        self.time = 0.
        host.initial(self.qpos)
        body = self

    def body(self,name):
        return self.bodies[name]


def mj_step(model, d, nstep):
    assert d is body and nstep in (10,50,200)
    if not d.steps:
        assert nstep == 200 and np.array_equal(d.ctrl,d.qpos[:6])
    d.buf[152:154] = model.actuator_forcerange[5]
    host.evolve(d.buf,nstep)
    d.steps += nstep
    d.time = float(d.buf[154])


class Renderer:
    def __init__(self, m, height, width):
        assert (height, width) == (720,1280)
        self.image = np.empty((height,width,3), dtype=np.uint8)

    def update_scene(self,d,camera):
        assert camera == 'top' and d is body

    def render(self):
        host.photograph(self.image)
        return self.image

    def close(self):
        pass
