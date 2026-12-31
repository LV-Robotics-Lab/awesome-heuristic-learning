"""Go2 exam adapter. Run in a dedicated Pyodide interpreter with MuJoCo WASM."""
import ast
import importlib.machinery
import importlib.util
import inspect
import json
import os
import re
import sys
from types import ModuleType, SimpleNamespace
import js
import numpy as np


def encode(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False, allow_nan=False,
                      default=lambda a: a.tolist() if isinstance(a, np.ndarray) else a.item())


def omit_meshes(xml):
    # Both pinned XMLs use explicit link inertials and contact primitives.
    # Leave all of them in the model. Visual meshes are drawn on the UI thread.
    assert xml.count('class="visual"') == 1 and xml.count('<inertial ') == 13
    return re.sub(r'<mesh\s[^>]*?/>', '', xml)


class MjSpec:
    """Translate only the MjSpec calls made by kao.build into MJCF."""
    @classmethod
    def from_file(cls, path):
        spec = cls()
        with open(path, encoding='utf8') as f:
            spec.xml = f.read()
        spec.option = SimpleNamespace()
        spec.worldbody = spec
        spec.geoms = [
            SimpleNamespace(classname=SimpleNamespace(name='visual'), tag=tag)
            for tag in re.findall(r'<geom\s[^>]*?class="visual"[^>]*/>', spec.xml)
        ]
        spec.sensors = []
        return spec

    def delete(self, g):
        self.xml = self.xml.replace(g.tag, '', 1)

    def add_hfield(self, name, size, nrow, ncol, userdata):
        assert len(userdata) == nrow*ncol and not userdata.any()
        dim = ' '.join(map(str, size))
        self.hf = f'<hfield name="{name}" size="{dim}" nrow="{nrow}" ncol="{ncol}"/>'

    def add_geom(self, name, type, hfieldname, rgba):
        assert type == 'hfield'
        color = ' '.join(map(str, rgba))
        self.floor = f'<geom name="{name}" type="{type}" hfield="{hfieldname}" rgba="{color}"/>'

    def add_light(self, pos, dir):
        self.light = '<light pos="{}" dir="{}"/>'.format(' '.join(map(str, pos)), ' '.join(map(str, dir)))

    def add_sensor(self, name, type, objtype, objname):
        assert objtype == 'site'
        self.sensors.append(f'<{type} name="{name}" site="{objname}"/>')

    def compile(self):
        xml = omit_meshes(self.xml)
        xml = xml.replace('<option ', f'<option timestep="{self.option.timestep}" ')
        xml = xml.replace('</asset>', self.hf + '</asset>')
        xml = xml.replace('</worldbody>', self.floor + self.light + '</worldbody>')
        xml = xml.replace('</mujoco>', '<sensor>' + ''.join(self.sensors) + '</sensor></mujoco>')
        return MjModel(xml)


class MjModel:
    @classmethod
    def from_xml_string(cls, xml, assets):
        # fang3.one passes the original official XML and adds a plane.
        core = assets['go2.xml'].decode()
        core = re.sub(r'<geom\s[^>]*?class="visual"[^>]*/>', '', core)
        core = omit_meshes(core)
        core = re.sub(r'^\s*<mujoco[^>]*>', '', core).replace('</mujoco>', '')
        return cls(xml.replace('<include file="go2.xml"/>', core))

    def __init__(self, xml):
        data = json.loads(js.go2Compile(xml))
        self.offset = SimpleNamespace(**data['offset'])
        self.opt = SimpleNamespace(timestep=data['dt'], impratio=data['impratio'],
                                   gravity=np.array(data['gravity']), cone=1)
        self.nhfielddata = data['nfield']
        self.hfield_data = np.zeros(self.nhfielddata, np.float32)
        self.fields = list(data['fields'])
        for key, a in data['fields'].items():
            values = np.array(a, float)
            if key in ('body_inertia', 'body_ipos', 'geom_friction'):
                values = values.reshape(-1, 3)
            if key == 'hfield_size':
                values = values.reshape(-1, 4)
            setattr(self, key, values)
        self.bodies = {k: SimpleNamespace(id=i) for i,k in enumerate(data['bodies'])}
        self.geoms = {k: SimpleNamespace(id=i) for i,k in enumerate(data['geoms'])}
        self.sensors = {k: SimpleNamespace(id=i, adr=[data['addresses'][i]])
                        for i,k in enumerate(data['sensors'])}

    def body(self, name):
        return self.bodies[name]

    def geom(self, name):
        return self.geoms[name]

    def sensor(self, name):
        return self.sensors[name]


class MjData:
    def __init__(self, m):
        js.go2Bind(encode(dict(fields={k: getattr(m,k).ravel() for k in m.fields},
                               pyramid=m.opt.cone == 0, dt=m.opt.timestep,
                               impratio=m.opt.impratio, gravity=m.opt.gravity)), m.hfield_data)
        o = m.offset
        a = self.packet = np.zeros(o.contact+1+2*256, dtype='<f8')
        self.qpos, self.qvel, self.ctrl = a[:19], a[19:37], a[37:49]
        self.xfrc_applied = a[o.xfrc:o.xmat].reshape(-1, 6)
        self.xmat = a[o.xmat:o.sensor].reshape(-1, 9)
        self.sensordata = a[o.sensor:o.contact]
        self.pairs = a[o.contact+1:].reshape(-1, 2)
        self.n = o.contact
        self.contact = self

    @property
    def geom(self):
        return self.pairs[:self.ncon].astype(np.int32)

    @property
    def ncon(self):
        return int(self.packet[self.n])

    @property
    def time(self):
        return float(self.packet[49])


def mj_resetData(m, d):
    # Called by fang3 directly after constructing a reset MjData. Every qpos
    # entry is overwritten by the original code before the first simulation step.
    assert d.time == 0.


def mj_step(m, d, nstep=1):
    assert nstep == 1
    js.go2Step(d.packet)


binding = ModuleType('mujoco')
binding.MjModel, binding.MjData, binding.MjSpec = MjModel, MjData, MjSpec
binding.mj_step, binding.mj_resetData = mj_step, mj_resetData
binding.mjtCone = SimpleNamespace(mjCONE_PYRAMIDAL=0)
binding.mjtGeom = SimpleNamespace(mjGEOM_HFIELD='hfield')
binding.mjtObj = SimpleNamespace(mjOBJ_SITE='site')
binding.mjtSensor = SimpleNamespace(mjSENS_GYRO='gyro', mjSENS_ACCELEROMETER='accelerometer')
sys.modules['mujoco'] = binding


def no_pool(*args, **kwargs):
    raise RuntimeError('Only individual episodes run here')


# run.one and the exam modules import Pool for their command-line launchers.
# The dedicated worker only calls the single-episode path.
mp = ModuleType('multiprocessing')
mp.Pool = no_pool
sys.modules['multiprocessing'] = mp
