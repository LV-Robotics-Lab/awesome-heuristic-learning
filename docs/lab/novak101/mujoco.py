"""Small API adapter for the reviewed sim_env.py calls.

The input assets consist of native MJB constants and one initial stereo pair.
Only the arm state, the two RGB arrays and the original calibration reach the
policy. MuJoCo dynamics, including contacts, run in the private WASM world.
"""
from hashlib import sha256
from types import SimpleNamespace as NS

import numpy as np
import novak_host as host

settings = None


class MjvOption:
    def __init__(self):
        self.geomgroup = np.ones(6, dtype=int)
        self.sitegroup = np.ones(6, dtype=int)


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        # desk_sim creates this MJCF anew, including seeded transforms. Its
        # physical counterpart was compiled with native MuJoCo at build time.
        got = sha256(xml.encode()).hexdigest()
        if got != settings['xml']:
            raise RuntimeError('MJCF differs from the selected scene · '+got)
        return cls()

    def __init__(self):
        s = settings['before']
        self._part = NS(mass=np.array(s['mass']), inertia=np.array(s['inertia']))
        self._geoms = [
            NS(name=g['name'], size=np.array(g['size']),
               friction=np.array(s['frictions'].get(g['name'], [])))
            for g in settings['geoms']
        ]
        self._names = {v.name: v for v in self._geoms if v.name}
        self.vis = NS(quality=NS())
        self.actuator_ctrlrange = np.array(settings['limits'])

    def body(self, name):
        if name != 'white_part':
            raise KeyError(name)
        return self._part

    def geom(self, name):
        return self._geoms[name] if isinstance(name, int) else self._names[name]


class MjData:
    def __init__(self, m):
        n = len(settings['names'])
        self.offset = 31 + 12*n
        self.buffer = z = np.zeros(self.offset + 1 + 2*128, dtype=np.float64)
        self.ctrl, self.qpos, self.qvel = z[:6], z[6:19], z[19:31]
        self._bodies = {
            name: NS(xpos=z[31+3*i:34+3*i], xmat=z[31+3*n+9*i:40+3*n+9*i])
            for i, name in enumerate(settings['names'])
        }
        self.checked = False
        host.initial(z)

    def body(self, name):
        return self._bodies[name]

    @property
    def contact(self):
        i = self.offset
        return NS(geom=self.buffer[i+1:i+1+2*int(self.buffer[i])].astype(np.int32).reshape(-1, 2))


def mj_setConst(m, d):
    # Each binary scene was saved after the native call to mj_setConst.
    # Check every edited parameter before consuming the corresponding scene.
    expected = settings['settings']
    # The two NumPy builds can round a uniform draw differently. Quantify
    # this in ulps. The solver uses the digest-verified native model bytes.
    d.ulp = 0

    def check(arr, target):
        delta = np.abs(arr.view(np.int64) - np.array(target).view(np.int64))
        d.ulp = max(d.ulp, int(delta.max()))
        if d.ulp > 4:
            raise RuntimeError('Seeded physical constants differ')

    for key in ('mass', 'inertia'):
        check(getattr(m.body('white_part'), key), expected[key])
    for key, values in expected['frictions'].items():
        check(m.geom(key).friction, values)
    if (m.vis.quality.offsamples, m.vis.quality.shadowsize) != (0, 512):
        raise RuntimeError('Unexpected image quality')
    d.checked = True


def mj_step(m, d, nstep):
    if not d.checked:
        raise RuntimeError('Scene mismatch')
    host.step(d.buffer, nstep)


class Renderer:
    """The released episode requests two reset shots when video=False."""
    def __init__(self, model, height, width):
        if (height, width) != (540, 960):
            raise ValueError('Camera shape')
        self.index = -1

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def update_scene(self, data, *, camera, scene_option):
        self.index += 1
        if camera != ('ugreen_front', 'iphone_top')[self.index]:
            raise RuntimeError('Unexpected camera')
        if scene_option.geomgroup[3:].any() or scene_option.sitegroup.any():
            raise RuntimeError('Collision proxies should be hidden in RGB')

    def render(self):
        return np.frombuffer(host.frame(self.index).to_py(), dtype=np.uint8).reshape(540, 960, 3)
