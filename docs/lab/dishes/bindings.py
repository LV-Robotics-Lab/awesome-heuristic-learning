"""MuJoCo function/array adapter for one immutable, SHA-checked program."""
import io
import json
import os
import sys
import zipfile
from pathlib import Path
from types import ModuleType, SimpleNamespace as Struct

import numpy as np
import wash_engine as sim

def unpack():
    for archive, prefix, target in (
        ("g1.whl", "mjlab/asset_zoo/robots/unitree_g1/xmls/", "g1"),
        ("hands.zip", "", "wuji"),
    ):
        with zipfile.ZipFile("/"+archive) as z:
            for item in z.infolist():
                name = item.filename
                if not name.startswith(prefix) or item.is_dir():
                    continue
                rel = Path(name.removeprefix(prefix))
                if ".." in rel.parts or rel.is_absolute():
                    raise ValueError(name)
                if rel.suffix.lower() not in (".xml", ".stl", ".obj"):
                    continue
                dst = Path("/assets") / target / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(z.read(item))
        os.unlink("/"+archive)
    os.environ.update(G1_XML="/assets/g1/g1.xml", WUJI_DIR="/assets/wuji",
                      HB_LEFT_STACK=".07095", HB_LEDGE_Z=".585",
                      HB_REAR_Z=".537", FOAM_E=".035")

def lookup(rows, k):
    if isinstance(k, str):
        return rows[1][k]
    return rows[0][k]

def names(seq, qpos=None):
    entries = [Struct(id=i, name=name) for i, name in enumerate(seq)]
    if qpos is not None:
        for row, pos in zip(entries, qpos):
            row.qposadr = [int(pos)]
    return entries, {r.name: r for r in entries}

class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        return cls(json.loads(sim.compile(xml)))

    def __init__(self, props):
        for key, val in props.items():
            if key.startswith(("jnt_", "geom_", "actuator_")) or key == "qpos0":
                val = np.array(val, dtype=float if key.endswith("range") or key=="qpos0" else np.int32)
                if key.endswith(("range", "trnid")):
                    val = val.reshape(-1, 2)
            setattr(self, key, val)
        self.opt = Struct(timestep=self.dt)
        self._body = names(self.bodies)
        self._joint = names(self.joints, self.jnt_qposadr)
        self._geom = names(self.geoms)

    def body(self, k): return lookup(self._body, k)
    def geom(self, k): return lookup(self._geom, k)
    def joint(self, k): return lookup(self._joint, k)

class MjData:
    def __init__(self, m):
        self.live = False
        self.m, self.time = m, 0.
        self.qpos = m.qpos0.copy()
        self.qvel = np.zeros(m.nv)
        self.xpos = np.zeros((m.nbody, 3))
        self.xmat = np.zeros((m.nbody, 9))
        self.ctrl = np.zeros(m.nu)
        self.qfrc_bias = np.zeros(m.nv)
        self.warning = []  # checked directly against live mjData in bridge.second

    def body(self, k):
        i = self.m.body(k).id
        return Struct(id=i, xpos=self.xpos[i], xmat=self.xmat[i])

def _fk(kind, d):
    assert not d.live
    sim.fk(kind, d.qpos, d.qvel, d.xpos, d.xmat)

def mj_forward(m, d):
    if sys._getframe(1).f_code.co_name == "init_full":
        sim.start(d.qpos, d.qvel, d.xpos, d.xmat)
        d.live = True
        d.rows = np.empty((16384, 8))
        d.efc_force = np.empty(16384*6)
    else:
        _fk(3, d)

def mj_kinematics(m, d): _fk(0, d)
def mj_comPos(m, d): _fk(1, d)
def mj_fwdPosition(m, d): _fk(2, d)

def mj_jac(m, d, J, rot, p, b):
    assert rot is None
    sim.jac(d.live, J, np.ascontiguousarray(p), b)

def mj_mulM(m, d, dst, src):
    assert d.live
    sim.mul(dst, src)

def mj_step1(m, d):
    assert d.live
    sim.first(d.qfrc_bias, d.xpos, d.xmat)

def mj_step2(m, d):
    assert d.live
    d.ncon = sim.second(d.ctrl, d.qpos, d.qvel, d.rows, d.efc_force)
    c = d.rows[:d.ncon]
    ids = c[:, :3].astype(np.int32)
    d.contact = Struct(geom=ids[:, :2], efc_address=ids[:, 2], dist=c[:,7], pos=c[:,4:7])
    d.time += m.dt

mj = ModuleType("mujoco")
for k, v in list(globals().items()):
    if k.startswith(("Mj", "mj_")):
        setattr(mj, k, v)
mj.mjtJoint = Struct(mjJNT_FREE=0)
sys.modules["mujoco"] = mj
sys.path.insert(0, "/task/src")
unpack()
