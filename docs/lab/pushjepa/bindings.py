"""Link the verified Python code to the existing single-world MuJoCo 3.15 WASM."""
from pathlib import Path
import concurrent.futures
import hashlib
import json
import sys
from types import ModuleType, SimpleNamespace as Struct
import numpy as np
import cv2 as cv
import push_engine as engine

cv.setNumThreads(1)
spec = json.loads(Path("/scene.json").read_text())
seed_for_model = 0
diagnostics = False
masks, controls = [], []

def unavailable(*args, **kwargs):
    raise RuntimeError("Offline-only entry point")

class Model:
    @classmethod
    def from_xml_string(cls, xml):
        # Reject a stale scene even if the model dimensions still match.
        if hashlib.sha256(xml.encode()).hexdigest() != spec["xmlsha"]:
            raise ValueError("MJCF fingerprint mismatch")
        return cls()

    def __init__(self):
        self.nq = 34
        self.geom_contype = np.array(spec["contype"], dtype=np.int32)
        self.geoms = {k: Struct(id=spec[k], friction=np.array(v)) for k,v in spec["friction"].items()}
        self.bodies = {k: Struct(mass=np.array(v), inertia=np.array(spec["inertia"][k]))
                       for k,v in spec["mass"].items()}
        self.variant = "main"

    def geom(self, name):
        return self.geoms[name]

    def body(self, name):
        return self.bodies[name]

def constants(m, _):
    # sim.Sim draws the parameters via the original PCG stream. Open the MJB
    # that has already undergone mj_setConst for exactly these numbers.
    key = str(seed_for_model)
    data = spec["variants"][key]
    def match(field, expected):
        # The same PCG64 draw can round one bit differently in the affine
        # transform on arm64 vs WASM. Check that, then report MJB values.
        expected = np.array(expected,dtype=np.float64)
        if not np.all(np.abs(expected-field) <= 4*np.abs(np.spacing(expected))):
            raise ValueError("Stress parameter mismatch")
        field[:] = expected
    for k, row in m.geoms.items():
        match(row.friction, data["friction"][k])
    for k, row in m.bodies.items():
        match(row.mass, data["mass"][k])
        match(row.inertia, data["inertia"][k])
    m.variant = key

class Data:
    def __init__(self, m):
        self.buffer = a = np.zeros(76 + 3*256)
        self.ctrl, self.qpos, self.qvel = a[:6], a[6:40], a[40:70]
        self.site_xpos = a[70:73].reshape(1,3)
        self.warning = Struct(number=a[74:75])
        self.contact = Struct()
        self.ncon = 0
        self.time = 0.
        self.opened = False

    def site(self, key):
        assert key == "tcp"
        return Struct(xpos=self.site_xpos[0])

    def refresh(self):
        self.time = float(self.buffer[73])
        n = self.ncon = int(self.buffer[75])
        self.contact.geom = self.buffer[76:76+2*n].astype(np.int32).reshape(-1,2)
        self.contact.dist = self.buffer[76+2*n:76+3*n]

def forward(m,d):
    if not d.opened:
        engine.open(m.variant)
        d.opened = True
    engine.forward(d.buffer)
    d.refresh()

def step(m,d):
    engine.step(d.buffer)
    d.refresh()

class Renderer:
    def __init__(self,m,h,w):
        assert (h,w) == (768,1024)
        self.enabled = self.ready = False

    def enable_depth_rendering(self):
        self.enabled = True

    def update_scene(self,d,camera):
        assert camera == "depth" and d.opened
        self.ready = True

    def render(self):
        assert self.ready and self.enabled
        self.ready = False
        z = np.empty((768,1024),np.float32)
        engine.depth(z)
        return z

mj = sys.modules["mujoco"] = ModuleType("mujoco")
mj.__version__ = spec["versions"]["mujoco"]
mj.MjModel, mj.MjData, mj.Renderer = Model, Data, Renderer
mj.mj_step, mj.mj_forward, mj.mj_setConst = step, forward, constants
mj.rollout = sys.modules["mujoco.rollout"] = ModuleType("mujoco.rollout")
mj.rollout.rollout = unavailable
if not hasattr(concurrent.futures, "ProcessPoolExecutor"):
    concurrent.futures.ProcessPoolExecutor = unavailable
sys.path.insert(0,"/task")
import arm, letters, sim, primitives, vision, policy, evaluate
from experiments import depth as sensors

# Preserve the original NPY files byte for byte. MEMFS is already in memory.
primitives.CACHE = Path("/tables")
def readonly_tables():
    return [np.load(primitives.CACHE/f"{ch}.npy", allow_pickle=False) for ch in letters.NAMES]
primitives.tables = policy.tables = readonly_tables
