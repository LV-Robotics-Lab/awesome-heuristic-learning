"""Observe a real bench.run call. No policy, action or physics is replaced."""
import hashlib
import json
import sys

import numpy as np
import PIL
import scipy
import mujoco

import angles
import bench
import first
import physics
import policy
import refill
import scene

FILES = {m.__file__: m.__name__ for m in (bench, scene, physics, first, refill, angles, policy)}
POLICIES = ("first", "refill", "angles", "policy")
WATCH = {"run", "camera", "inspect", "act", "look", "record", "move"}
HELPERS = {"setup", "__init__", "observe", "drive", "_step", "relocate", "settle"}


def describe():
    return json.dumps({"python": sys.version.split()[0], "numpy": np.__version__,
                       "scipy": scipy.__version__, "pillow": PIL.__version__,
                       "mujoco": mujoco.__version__, "modes": [*scene.MODES, scene.EXTRA],
                       "policies": POLICIES, "limit": bench.LIMIT})


def arguments(config):
    p, m, s, split = (config[key] for key in ("policy", "mode", "seed", "split"))
    if p not in POLICIES or m not in (*scene.MODES, scene.EXTRA):
        raise ValueError("Unknown policy or condition")
    if split not in ("dev", "test") or type(s) is not int or not 0 <= s <= 4294967295:
        raise ValueError("Expected a nonnegative 32-bit seed")
    pair = config.get("pair")
    if pair is not None:
        if split != "dev" or len(pair) != 2 or not all(isinstance(w, str) and len(w) == 4
                and w.isascii() and w.isalpha() and w.isupper() for w in pair):
            raise ValueError("Expected two four-letter ASCII words")
    return p, m, s, split, pair


def owner(frame):
    names = []
    while frame and frame.f_code.co_filename in FILES:
        name = frame.f_code.co_name
        if name in WATCH or name in HELPERS:
            names.append(name)
        frame = frame.f_back
    return " › ".join(reversed(names))


class Cut(Exception):
    pass


class Observer:
    def __init__(self, send, through, start):
        self.send = send
        self.through = through
        self.start = start
        self.root = None
        self.count = 0
        self.label = None
        self.calls = []
        self.state = dict(obs=0, row="____", first="", goal="", action=None)
        self.prev = {}
        self.last = None
        self.last_time = -1

    def emit(self, frame, pos, kind, *, delay=145, image=None, **extra):
        self.count += 1
        now = self.root.f_locals
        sim = now["sim"]
        time = round(sim.data.time * 400)
        self.last_time = time
        if self.count < self.start and kind != "result":
            self.calls.clear()
            return
        event = dict(pos=pos, kind=kind, file=FILES[frame.f_code.co_filename]+".py",
                     owner=owner(frame), calls=self.calls, delay=delay, tick=time,
                     letters=now["letters"], steps=now.get("steps", 0),
                     q=sim.data.qpos.tolist(), **self.state, **extra)
        self.calls = []
        if kind == "result" or self.count == self.through:
            event["last"] = kind == "result"
            self.last = event
            if image is not None and self.through > 0:
                import js
                js.wordRGB(image)
            if kind != "result":
                raise Cut()
        elif self.send(event, image) is False:
            raise Cut()

    def phase(self, frame, pos):
        if 98 <= pos <= 108:
            self.emit(frame, pos, "motion", delay=28)
        elif pos == 72:
            self.emit(frame, pos, "settle", delay=35)

    def __call__(self, frame, event, arg):
        f = FILES.get(frame.f_code.co_filename)
        if f is None:
            return
        name = frame.f_code.co_name
        if event == "call":
            if name not in WATCH and name not in HELPERS:
                return
            if name == "run":
                self.root = frame
            if name != "record":
                path = owner(frame)
                if self.calls and self.calls[-1]["path"] == path:
                    self.calls[-1]["n"] += 1
                else:
                    self.calls.append(dict(path=path, n=1))
            if name not in WATCH:
                return
            if name == "record":
                # physics._step calls the author's 30 Hz frame hook. Stop on
                # the active source line in move or bench.run while it runs.
                caller = frame.f_back
                while caller is not None and caller.f_code.co_name not in ("run", "move"):
                    caller = caller.f_back
                if caller is not None:
                    self.phase(caller, caller.f_lineno)
                return
            frame.f_trace_lines = name in ("run", "act", "look", "move")
            return self
        if event not in ("line", "return"):
            return self
        line = frame.f_lineno
        prev = self.prev.get(frame)
        if event == "return":
            self.prev.pop(frame, None)
        else:
            self.prev[frame] = line
        v, state = frame.f_locals, self.state
        if name == "run":
            if prev == 23:
                state.update(first=v["first"], goal=v["first"])
                self.emit(frame, prev, "reset", delay=280)
            if prev == 63:
                slot = v["ids"].index(v["i"])
                row = state["row"]
                state.update(row=row[:slot]+"_"+row[slot+1:], report=[], action=None)
                self.emit(frame, prev, "remove", moved=v["i"], delay=640)
            if prev == 67:
                state.update(goal=v["cur"], action=None)
                self.emit(frame, prev, "switch", delay=780)
            if event == "return" and arg is not None:
                info, trace = arg
                self.emit(frame, line, "result", result=info, history=trace["history"])
        elif name == "camera" and event == "return" and arg is not None:
            state.update(obs=state["obs"]+1, action=None, slots=[], blocks=[], wide=[],
                         match=[], losses=[], rotated=0, queue=[], report=[],
                         digest=hashlib.sha256(arg.tobytes()).hexdigest()[:16])
            self.emit(frame, line, "rgb", image=arg, delay=170)
        elif name == "look":
            found = 17 if f == "first" else 20 if f == "policy" else 19
            if prev == found and line != prev:
                state.update(slots=[int(x) for x, p in v["refs"]],
                             blocks=[z for z, p in v["blocks"]], wide=list(v.get("wide", [])))
                self.emit(frame, prev, "detect")
            if f != "first" and prev == (27 if f == "policy" else 26):
                state.update(rotated=len(v["views"]))
                self.emit(frame, prev, "rotate", delay=100)
            if event == "return" and arg is not None:
                if arg[2] is not None:
                    costs = arg[2]
                    if not np.isfinite(costs).all():
                        raise ArithmeticError("Non-finite patch costs")
                    state["losses"] = costs.tolist()
                self.emit(frame, line, "loss")
        elif name == "act":
            if f == "first" and prev == 32:
                state["queue"] = list(v["self"].queue)
                self.emit(frame, prev, "queue", delay=105)
            if f == "refill" and line == 9:
                self.emit(frame, line, "skip", slot=v["j"], delay=85)
            if f in ("policy", "angles") and prev == (44 if f == "policy" else 43):
                state.update(match=v["match"].tolist(), losses=v["scores"].tolist())
                self.emit(frame, prev, "assign", delay=200)
            if event == "return":
                state.update(action=arg)
                if f == "first":
                    state["queue"] = list(v["self"].queue)
                self.emit(frame, line, "act" if arg is not None else "stop", delay=260)
        elif name == "move" and prev and 98 <= prev <= 108:
            # Include exact endpoints of the short holds between 30 Hz samples.
            if round(v["self"].data.time * 400) != self.last_time:
                self.phase(frame, prev)
        elif name == "inspect" and event == "return" and arg is not None:
            row, ids, deviations = arg
            slots = []
            for j, dest in enumerate(scene.SLOTS):
                i = int(np.argmin(np.linalg.norm(v["poses"][:,:2]-dest, axis=1)))
                slots.append([i, float(deviations[j]), *v["poses"][i,2:].tolist(),
                              bool(v["lifted"][i]), ids[j] >= 0])
            state.update(row=row, report=slots, action=None)
            self.emit(frame, line, "grade", delay=215)
        return self


def traced(config, send, through=0, start=1):
    args = arguments(config)
    watch = Observer(send, through, start)
    before = sys.gettrace()
    try:
        sys.settrace(watch)
        bench.run(*args, trace=True)
    except Cut:
        pass
    finally:
        sys.settrace(before)
        watch.root = None
        watch.prev.clear()
    return watch.last


def trace_run(config, through, start=1):
    import js
    def send(event, image):
        from pyodide.ffi import run_sync
        if image is not None:
            js.wordRGB(image)
        payload = json.dumps(event, allow_nan=False)
        if through > 0:
            js.wordStop(payload)
            return True
        return run_sync(js.wordGate(payload))
    return json.dumps(traced(json.loads(config), send, through, start), allow_nan=False)
