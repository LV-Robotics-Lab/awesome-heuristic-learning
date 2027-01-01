"""Thin bridge from the pinned Python planner to its private MuJoCo 4.2 world."""
import io
import json
import math
import sys
import types
import zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

import numpy as np
import scipy
import hlr6_engine as _js


class Model:
    def __init__(self, xml):
        spec = json.loads(_js.build(xml))
        self._key = spec["key"]
        self.jnt_range = np.array(spec["bounds"]).reshape(-1, 2)
        self.dim = spec["dim"]
        self._case = np.array(spec["socket"], dtype=float)

    from_xml_string = classmethod(lambda cls, xml: cls(xml))

    def body(self, name):
        if name != "case" or not len(self._case):
            raise KeyError(name)
        return types.SimpleNamespace(pos=self._case[:3], quat=self._case[3:])


class Data:
    def __init__(self, model):
        self._key = _js.allocate(model._key)
        nq, nv, nu, nb = model.dim
        self._block = data = np.zeros(nq + nv + nu + 12 * nb)
        self.qpos, self.qvel, self.ctrl, p, R = np.split(data, np.cumsum([nq, nv, nu, 3 * nb]))
        self.xpos = p.reshape(nb, 3)
        self.xmat = R.reshape(nb, 9)
        _js.sync(self._key, 0, data)


def mj_kinematics(m, d):
    _js.sync(d._key, 1, d._block)


def mj_forward(m, d):
    if len(m._case):
        _js.fixture(m._key, m._case)
    _js.sync(d._key, 2, d._block)


def mj_step(m, d):
    _js.sync(d._key, 3, d._block)


class Camera:
    def __init__(self):
        self.lookat = np.zeros(3)


class Renderer:
    def __init__(self, model, h, w):
        if (h, w) != (384, 384):
            raise ValueError("R6 optics require 384 × 384")

    def update_scene(self, data, camera):
        if (camera.azimuth, camera.elevation) != (90, -90):
            raise ValueError("Unexpected camera direction")
        self.handle = data._key
        self.eye = (*camera.lookat[:2], camera.distance)

    def render(self):
        rgb = _js.image(self.handle, *self.eye).to_py()
        return np.frombuffer(rgb, np.uint8).reshape(384, 384, 3)

    def close(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()


mj = types.ModuleType("mujoco")
mj.MjModel, mj.MjData, mj.MjvCamera, mj.Renderer = Model, Data, Camera, Renderer
mj.mj_forward, mj.mj_step, mj.mj_kinematics = mj_forward, mj_step, mj_kinematics
sys.modules["mujoco"] = mj
sys.path.insert(0, "/study/sim")
import env as _env


def arena_xml(task_number, seed, offset):
    """Evaluator setup only. Shift free bodies before compiling, as in eval/shifted.py."""
    task = _env.TASKS[task_number]
    xml, bases, goals = _env.scene(task, seed)
    shifts, kick = [], None
    if offset:
        root = ET.fromstring(xml)
        rng = np.random.default_rng([seed, 0x53484946])
        for body in root.findall("./worldbody/body"):
            if body.find("freejoint") is None:
                continue
            assert body.get("name") == f"item{len(shifts)}"
            angle = rng.uniform(-math.pi, math.pi)
            delta = 5 * np.array([np.cos(angle), np.sin(angle)])
            pos = np.fromstring(body.get("pos"), sep=" ")
            pos[:2] += delta / 1000
            body.set("pos", _env.vec(pos))
            shifts.append(delta.tolist())
        assert len(shifts) == len(goals)
        xml = ET.tostring(root, encoding="unicode")
    if task_number == 1:
        rng = np.random.default_rng(seed + 107)
        placed = bool(rng.integers(2))
        approach = int(rng.integers(int(placed), len(goals)))
        target = int(rng.integers(approach)) if placed else approach
        delay = int(rng.integers(80, 240))
        kick = [placed, approach, target, delay, rng.uniform(-.012, .012),
                (-1 if placed else 1) * rng.uniform(.183, .199)]
    return json.dumps(dict(name=task, xml=xml, bases=bases, goals=goals, kick=kick, shifts=shifts))


class Pipe:
    """Only RGB replies enter the planning coroutine. The byte protocol is unchanged."""
    def __init__(self):
        self.stdin = self.stdout = self
        self.brain = _camera["brain"]()
        self.packet = None
        self.reply = io.BytesIO()

    def readline(self):
        for event in self.brain:
            if isinstance(event, tuple):
                length, self.packet = event
                return str(length)
            yield event
        raise RuntimeError("Planner ended without further controls")

    def write(self, data):
        if len(data) != 442368:
            raise ValueError("Truncated camera reply")
        self.reply = io.BytesIO(data)
        return len(data)

    def flush(self):
        pass

    def read(self, n):
        buf, self.packet = self.packet, None
        if buf is None or len(buf) != n:
            raise ValueError("Command packet mismatch")
        return buf


def _open(*args, **kwargs):
    return Pipe()


def _input(size):
    buf = _policy.p.reply.read(size)
    if len(buf) != size:
        raise ValueError("Missing sensor frame")
    return buf


def _run():
    while True:
        values = yield from _policy.step()
        _js.action(values, _policy.phase, _policy.i, _policy.j, len(_policy.u))
        yield 164


def initialize():
    global _policy, _session
    if globals().get("_session") is not None:
        _session.close()
        _policy.p.brain.close()
    clear_trace()
    _policy = _camera["Policy"](None, None, None)
    _policy.connect(None, types.SimpleNamespace(_key=-1))
    _session = _run()
    return json.dumps(_policy.home.tolist())


def advance():
    return next(_session)


def load(trace=True):
    global _camera
    with zipfile.ZipFile("/study/sim/p.zip") as arc:
        assert arc.namelist() == ["camera.py"]
        code = arc.read("camera.py").decode("utf-8")
    _camera = dict(__name__="camera", _input=_input)
    compile_policy(code, _camera, trace)
    _camera["sp"] = types.SimpleNamespace(Popen=_open, PIPE=None)
    return code
