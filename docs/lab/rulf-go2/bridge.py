"""Bind the original Rulf program to the site's MuJoCo 3.15 solver."""

import json
from pathlib import Path
from types import SimpleNamespace, ModuleType
import sys

import js
import numpy as np


def encode(x):
    return json.dumps(x, separators=(",", ":"), allow_nan=False,
                      default=lambda v: v.tolist() if isinstance(v, np.ndarray) else v.item())


class Model:
    def __init__(self, rise):
        body = metadata["bodies"]
        assert body[1] == "base_link"
        self.by_name = {k: i for i, k in enumerate(body)}
        info = json.loads(js.rulfSelect(rise))
        self.geoms = {k: i for i, k in enumerate(info["geoms"]) if k}
        self.geom_friction = np.array(info["friction"], dtype=np.float64).reshape(-1, 3)
        self.jnt_qposadr = np.array(metadata["jnt_qposadr"])
        self.actuator_trnid = np.array(metadata["actuator_trnid"])

    def body(self, name):
        return SimpleNamespace(id=self.by_name[name])

    def geom(self, name):
        return SimpleNamespace(id=self.geoms[name])


class MjData:
    def __init__(self, m):
        self.buf = np.zeros(60+256*2, dtype=np.float64)
        self.qpos = self.buf[:19]
        self.qvel = self.buf[19:37]
        self.ctrl = self.buf[37:49]
        self.xfrc_applied = np.zeros((18, 6), dtype=np.float64)

    @property
    def time(self):
        return float(self.buf[50])

    def sensor(self, name):
        part = {"imu_quat": slice(51, 55), "imu_gyro": slice(55, 58)}[name]
        return SimpleNamespace(data=self.buf[part])

    @property
    def contact(self):
        for i in range(60, 60 + 2*int(self.buf[58]), 2):
            yield SimpleNamespace(geom1=int(self.buf[i]), geom2=int(self.buf[i+1]))

    @property
    def warning(self):
        return SimpleNamespace(number=(int(self.buf[59]),))

    def __copy__(self):
        # The R37 launcher creates one pre-frame point at t=0 and immediately
        # starts from it. A later snapshot would also need a WASM data copy.
        if self.time != 0.:
            raise ValueError("This adapter only accepts a fresh start")
        d = MjData(None)
        d.buf[:] = self.buf
        d.xfrc_applied[:] = self.xfrc_applied
        return d


def mj_forward(m, d):
    js.rulfAdvance(True, d.buf, m.geom_friction)


def mj_step(m, d):
    d.buf[49] = d.xfrc_applied[1, 1]
    js.rulfAdvance(False, d.buf, None)


def install(text):
    global go2, sim, decision, extend, r37, metadata, params, later
    metadata = json.loads(text)
    sys.path.insert(0, "/rulf")
    mj = ModuleType("mujoco")
    mj.__version__ = "3.15.0"
    mj.MjModel = Model
    mj.MjData = MjData
    mj.mj_step = mj_step
    mj.mj_forward = mj_forward
    sys.modules["mujoco"] = mj
    import go2
    import decision
    import extend
    from sim_policy import runtime as r37
    sim = go2.sim
    sim._terrain = Model
    params = dict(go2.read("data/v10.json"), patch=go2.read("data/selected.json"))
    later = go2.read("rules/later.json")


def normalized(y):
    return {k: y[k] for k in ("steps", "history", "metrics", "passed", "failure", "windows", "moves",
                                "inputs", "executed", "override")}


def options(scene, mode, cut):
    if mode in ("V20", "V29", "raw"):
        ctl = r37._controller(params, None, [])
        point = r37._start(scene, params, ctl)
        def archived(tick, state, gyro):
            return r37._choose(mode, state, gyro)
        return dict(decide=archived, point=point, t=0), None
    if mode == "later":
        # Match extend.pair. Finish its reference run, then restart from rest.
        # Only the first eligible rearm call can schedule an intervention.
        ref = sim.run(scene, params, extend.frozen, t=go2.T)
        initial = ref["override"]
        offer = extend.first_offer(ref["calls14"], go2.T+4) if initial and initial[0]["action"]==0 else None
        if offer is None:
            return dict(decide=extend.frozen, t=go2.T), (ref, None)
        def additional(tick, state, gyro):
            go2.check(tick==offer[0], "Unexpected later decision time")
            return extend.later_choice(later, gyro)[1]
        return dict(decide=additional, t=offer[0]), (ref, offer)
    if mode == "R35":
        rule = decision.checked(dict(decision.ORIGINAL, threshold_mrad_s=cut))
        def threshold(tick, state, gyro):
            return decision.select(rule, state, gyro)[1]
        return dict(decide=threshold,t=go2.T), None
    if mode == "early":
        def early(tick, state, gyro):
            return decision.early(state, gyro)[2][0]
        return dict(decide=early,t=go2.T), None
    code = decision.ACTIONS[mode]
    def replay(tick, state, gyro):
        return code if tick == go2.T else decision.early(state, gyro)[2][0]
    return dict(decide=replay,t=go2.T), None


def parse(payload):
    scene, mode, cut = json.loads(payload)
    scene["push"] = list(map(float,scene["push"]))
    return scene, mode, cut


def direct(payload):
    scene, mode, cut = parse(payload)
    if mode in ("V20","V29","raw"):
        y = r37.rollout(scene,None,mode)
    elif mode == "later":
        y = extend.pair(scene,params,later,go2.T+4)["candidate"]
    else:
        kwargs, _ = options(scene,mode,cut)
        y = sim.run(scene,params,**kwargs)
    return encode(normalized(y))
