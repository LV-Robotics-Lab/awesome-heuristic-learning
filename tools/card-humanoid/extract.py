"""Rebuild CARD visual offsets from the site's mirrored Gymnasium XML.

Install mujoco==3.3.2. Run this file from any directory. The original scene
runs in its own WASM runtime. This module only exports local visual offsets,
joint axes and link names for Three.js. No controller assets are bundled.
"""
import hashlib
import json
from pathlib import Path

import mujoco as mj
import numpy as np

if mj.__version__ != '3.3.2':
    raise RuntimeError('Please use mujoco==3.3.2')

assets = Path(__file__).resolve().parents[2] / 'docs/lab/envpool'
# EnvPool adds its license header before the original Gymnasium 1.2.2 file.
xml = (assets / 'humanoid.xml.txt').read_bytes()
xml = xml[xml.index(b'<mujoco'):]
assert hashlib.sha256(xml).hexdigest() == '85816f372c826d2094b4a598918233bd9c5843b2439119eece2733bdc2e0d073'
m = mj.MjModel.from_xml_string(xml.decode())
assert (m.nu, m.nbody, m.nq, m.nv, m.opt.timestep) == (17, 14, 24, 23, .003)
shapes = []
for i in range(m.ngeom):
    g = m.geom(i)
    if g.type[0] == mj.mjtGeom.mjGEOM_PLANE:
        continue
    rot = np.zeros(9)
    mj.mju_quat2Mat(rot, g.quat)
    body = m.body(g.bodyid[0])
    shapes.append(dict(i=i, name=g.name, type=int(g.type[0]), mesh=-1,
                       color=g.rgba.tolist(), size=g.size.tolist(),
                       body=body.name, id=body.id, offset=g.pos.tolist(), rot=rot.tolist()))
out = {'shapes': shapes, 'meshes': {}, 'ngeom': m.ngeom, 'motors': [
    m.actuator(i).name for i in range(m.nu)
]}
(assets / 'card/scene.js').write_text(
    '// Local rendering offsets extracted from ../humanoid.xml.txt. See tools/card-humanoid/extract.py.\n'
    'export const scene=' + json.dumps(out, separators=(',', ':')) + ';\n'
)
