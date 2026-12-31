"""Observe selected returns and control ticks of the original benchmark.evaluate."""
import json
import math
import sys

import numpy as np
import scipy
import mujoco
import benchmark
import controllers
import policy
import protocols
import simulation
import verify

SOURCE = {m.__file__: m.__name__ for m in
          (benchmark, controllers, policy, protocols, simulation, verify)}
NAMES = {"evaluate", "make_controller", "reset", "run", "target", "flip_target",
         "policy", "control", "delayed", "f", "<lambda>", "terrain", "action_name"}
STEPS = 10


def describe():
    return json.dumps(dict(python=sys.version.split()[0], numpy=np.__version__,
                           scipy=scipy.__version__, mujoco=mujoco.__version__,
                           nominal=[vars(x) for x in protocols.nominal()],
                           flips=controllers.FLIPS, step=STEPS))


def config(data):
    key = data["trick"]
    if key not in controllers.ALL:
        raise ValueError("Unknown trick")
    case = next(protocols.nominal([key]))
    slope = float(data.get("slope", case.slope))
    speed = float(data.get("speed", 16))
    friction = float(data.get("friction", 1))
    method = data.get("method", "fixed")
    region = data.get("region", "both")
    if not (34 <= slope <= 43 and 15.2 <= speed <= 16.8 and .75 <= friction <= 1.25):
        raise ValueError("Unsupported course")
    if region not in ("lip", "runout", "both"):
        raise ValueError("Invalid surface")
    if method != "fixed" and (key not in controllers.FLIPS or
                              method not in ("linear", "closest") or not 38 <= slope <= 40):
        raise ValueError("Invalid calibration")
    if (case.slope, 16, 1, "fixed", "both") == (slope, speed, friction, method, region):
        return case
    return protocols.Case(key, slope, speed, friction, region, method, "custom")


def path(frame):
    names = []
    while frame:
        code = frame.f_code
        file = SOURCE.get(code.co_filename)
        if file is None:
            break
        name = code.co_name
        if name in NAMES and name != "<lambda>":
            names.append(name)
        frame = frame.f_back
    return " › ".join(reversed(names))


class Pause(Exception):
    pass


def convert(v):
    if isinstance(v, np.ndarray):
        return v.tolist()
    return v.item()


def encode(e):
    return json.dumps(e, default=convert, allow_nan=False, separators=(",", ":"))


class Observe:
    def __init__(self, send, end, start, record):
        self.send, self.end, self.start, self.record = send, end, start, record
        self.tick = self.count = 0
        self.d = None
        self.previous = 0
        self.last = None
        self.request = np.zeros(29)
        self.target = None
        self.calls = {}
        self.peaks = np.zeros(5)
        self.tagged = set()
        self.meta = {"force": [0.0]*5, "touch": [0.0]*2, "lift": None, "land": None}
        self.flip = self.yaw = 0.0
        self.observed = False

    def emit(self, frame, pos, kind, delay=29, **extra):
        self.count += 1
        if self.count < self.start and kind != "result":
            self.calls.clear()
            return
        d = self.d
        e = dict(file=SOURCE[frame.f_code.co_filename]+".py", pos=pos, owner=path(frame),
                 calls=[dict(path=p, n=n) for p,n in self.calls.items()],
                 kind=kind, tick=self.tick, delay=delay,
                 q=d.qpos.tolist(), v=d.qvel[6:35].tolist(), target=self.target,
                 ctrl=self.request.tolist(), flip=self.flip, yaw=self.yaw,
                 peak=self.peaks.tolist(),
                 **self.meta, **extra)
        self.calls.clear()
        if kind == "result" or self.count == self.end:
            self.last = e
            if kind == "result":
                e["last"] = True
            else:
                raise Pause()
        elif self.send(e) is False:
            raise Pause()

    def sample(self, frame, values):
        d, a, zone = self.d, values["a"], values["zone"]
        self.tick = values["i"] + 1
        self.observed = self.tick % 50 == 0
        state = self.meta
        if a[2] > .1:
            state["lift"] = self.tick
        if a[3] > .1 and state["land"] is None:
            state["land"] = self.tick
        # Unwrap the same board axes as verify.run, incrementally and only
        # for the display. The original vectorized scorer still decides.
        w, x, y, z = d.qpos[39:43]
        axis = 1-2*(x*x+z*z)
        yaw = math.atan2(2*(w*z-x*y), axis)
        flip = math.atan2(2*(w*x+y*z), axis)
        self.flip += math.remainder(flip-self.flip, math.tau)
        if values["name"] in ("wildcat", "tamedog"):
            self.yaw = math.atan2(2*(x*y+w*z), 1-2*(y*y+z*z))
        else:
            self.yaw += math.remainder(yaw-self.yaw, math.tau)
        state.update(force=a.tolist(), touch=zone.tolist())
        if self.record is not None:
            self.record(d, a, zone)
        np.maximum(self.peaks, a, out=self.peaks)
        # Force chatter often includes several on/off transitions per skier
        # pose. Preserve the first touch of each kind and all 50 Hz samples.
        tags = {i for i, active in enumerate((a[2] > .1, a[3] > .1, a[4] > 1,
                                             zone[0] > 1, zone[1] > 1)) if active}
        if self.tick % STEPS == 0 or self.tick == values["steps"] or tags - self.tagged:
            self.emit(frame, 77, "integrate", delay=21)
            self.peaks.fill(0)
        self.tagged.update(tags)

    def __call__(self, frame, event, arg):
        file = SOURCE.get(frame.f_code.co_filename)
        if file is None:
            return
        name = frame.f_code.co_name
        if event == "call":
            if name not in NAMES:
                return
            if name != "<lambda>":
                key = path(frame)
                self.calls[key] = self.calls.get(key, 0)+1
            if name in ("f", "<lambda>", "terrain", "action_name", "make_controller"):
                return
            frame.f_trace_lines = name == "run"
            return self
        if event == "line":
            pos = frame.f_lineno
            prior, self.previous = self.previous, pos
            if (pos, prior) in ((61, 60), (63, 62)):
                # These two lines immediately follow completed calls into
                # MuJoCo, including when the native functions are C bindings.
                key = "evaluate › run › " + ("mj_step" if pos == 61 else "mj_contactForce")
                self.calls[key] = self.calls.get(key, 0)+1
            elif pos == 78:
                self.sample(frame, frame.f_locals)
            elif pos == 104:
                v = frame.f_locals
                for k in ("Q", "F", "tip", "yaw", "somersault", "h", "M"):
                    if not np.isfinite(v[k]).all():
                        raise ArithmeticError("Non-finite "+k)
                self.emit(frame, 103, "ride", 280, distance=float(v["dist"]),
                          hands=v["contact"].tolist(), body=float(v["bad"]))
            return self
        if event != "return" or arg is None:
            return self
        pos = frame.f_lineno
        if name == "reset":
            self.d = arg
            self.observed = True
            self.target = arg.qpos[7:36].tolist()
            self.emit(frame, pos, "reset", 220)
        elif name in ("target", "flip_target"):
            self.target = arg.tolist()
            if self.observed:
                self.emit(frame, pos, name, 28)
        elif name in ("policy", "control", "delayed"):
            if name != "delayed":
                self.target = frame.f_locals["q"].tolist()
            self.request = arg
            if self.observed:
                self.emit(frame, pos, name, 25)
        elif name == "evaluate":
            self.emit(frame, pos, "result", result=arg)
        return self


def traced(data, send, end=0, start=1, record=None):
    case = config(data)
    witness = Observe(send, end, start, record)
    old = sys.gettrace()
    try:
        sys.settrace(witness)
        benchmark.evaluate(case)
    except Pause:
        pass
    finally:
        sys.settrace(old)
        witness.d = None
    return witness.last


def snow_run(data, end, start=1):
    import js
    def send(event):
        if end > 0:
            js.snowStop(encode(event))
            return True
        from pyodide.ffi import run_sync
        return run_sync(js.snowGate(encode(event)))
    return encode(traced(json.loads(data), send, end, start))
