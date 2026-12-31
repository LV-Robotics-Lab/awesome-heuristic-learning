"""Run the verified 2,032-byte policy against the gallery's Chipmunk world.

The controller is imported unchanged. Only episode() in the evaluator gets
suspension sites. Monitoring observes actual Python frames, without calling the
policy twice or passing visualization data into it.
"""
import ast
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, "/pusht")
import policy


class ActionBox:
    def contains(self, a):
        return (isinstance(a, np.ndarray) and a.shape == (2,)
                and np.can_cast(a.dtype, np.float32)
                and bool(np.all((a >= 0) & (a <= 512))))


class Environment:
    """Adapt the pixels mode and TimeLimit of gym-pusht 0.1.8, Apache-2.0."""
    action_space = ActionBox()

    def __init__(self, world):
        self.world = world

    def image(self):
        raw = self.world.sensor().to_py()
        return np.frombuffer(raw, dtype=np.uint8).reshape(96, 96, 3).copy()

    def reset(self, seed):
        # Gymnasium seeding.np_random(seed) uses SeedSequence and PCG64.
        rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed)))
        self.world.reset(int(rng.integers(50, 450)), int(rng.integers(50, 450)),
                         int(rng.integers(100, 400)), int(rng.integers(100, 400)),
                         float(rng.uniform(-np.pi, np.pi)))
        self.count = 0
        return self.image(), {"is_success": False}

    def step(self, action):
        coverage = self.world.step(float(action[0]), float(action[1]))
        self.count += 1
        success = coverage > .95
        reward = np.clip(coverage / .95, 0, 1)
        return (self.image(), reward, success, self.count >= 300,
                {"coverage": coverage, "is_success": success})


def install(env):
    path = Path("/pusht/evaluate.py")
    body = ast.parse(path.read_bytes(), str(path)).body
    func, = [n for n in body if isinstance(n, ast.FunctionDef) and n.name == "episode"]
    pause = {29: "reset", 36: "action", 42: "step"}

    class Suspend(ast.NodeTransformer):
        def visit(self, node):
            result = super().visit(node)
            if isinstance(node, ast.stmt) and node.lineno in pause:
                marker = ast.parse("yield " + repr(pause.pop(node.lineno))).body[0]
                return [result, ast.increment_lineno(marker, node.end_lineno - 1)]
            return result

    Suspend().visit(func)
    assert not pause
    scope = dict(env=env, policy=policy)
    exec(compile(ast.Module([func], []), str(path), "exec"), scope)
    return scope["episode"]


def xy(z):
    return [float(z.real), float(z.imag)]


class Visits:
    def __init__(self):
        self.pending = []
        self.prev = 0
        mon = sys.monitoring
        slot, event = mon.PROFILER_ID, mon.events
        mon.use_tool_id(slot, "Push-T observations")
        mon.register_callback(slot, event.PY_RETURN, self.returned)
        mon.register_callback(slot, event.PY_YIELD, self.yielded)
        mon.register_callback(slot, event.LINE, self.line)
        for fn in (Environment.reset, Environment.step, ActionBox.contains, policy.cost):
            mon.set_local_events(slot, fn.__code__, event.PY_RETURN)
        mon.set_local_events(slot, policy.see.__code__, event.PY_RETURN | event.LINE)
        mon.set_local_events(slot, policy.play.__code__, event.PY_YIELD | event.LINE)

    def append(self, frame, site, name, data, line=None):
        # Select only real frames between the active operation and episode.
        span = None
        if frame is not site:
            # Repeated cost() calls can share a line. CPython's active
            # instruction carries the precise start and end columns.
            pos = list(site.f_code.co_positions())[site.f_lasti // 2]
            if pos[0] == pos[1] == site.f_lineno and pos[2] is not None:
                span = pos[2:]
        path = []
        while frame:
            path.append(frame.f_code.co_qualname)
            if frame.f_code.co_name == "episode":
                break
            frame = frame.f_back
        if frame is None:
            raise RuntimeError("Observation outside the evaluator")
        self.pending.append(dict(key=name, data=data, path=path[::-1],
                                 line=line or site.f_lineno, span=span,
                                 file=Path(site.f_code.co_filename).name))

    def returned(self, code, offset, value):
        frame = sys._getframe(1)
        local = frame.f_locals
        name = code.co_name
        if name == "reset":
            data = [int(local["seed"])]
        elif name == "step":
            data = [local["action"].tolist(), float(value[4]["coverage"]), float(value[1])]
        elif name == "contains":
            data = [bool(value)]
        elif name == "see":
            eye, center, h = value
            # The policy's c is the mass center. The drawn contour starts
            # 45 px behind that center along its rotated local y axis.
            data = [xy(eye), xy(center), xy(center - 45j * h) + [float(np.angle(h))]]
        elif name == "cost":
            data = [int(np.count_nonzero(value)), int(value.size)]
        else:
            raise AssertionError(name)
        self.append(frame, frame.f_back, name, data)

    def yielded(self, code, offset, value):
        frame = sys._getframe(1)
        if value is None:
            self.append(frame, frame.f_back, "wait", [int(frame.f_locals["k"])])
        else:
            self.append(frame, frame, "yield", [value.tolist(), xy(frame.f_locals["a"])])
        self.prev = 0

    def line(self, code, line):
        frame = sys._getframe(1)
        # LINE fires before executing a statement. Inspect its result at
        # the next executed line and keep the previous source coordinate.
        if code is policy.see.__code__:
            if line == 8:
                v = frame.f_locals
                positions = (v["x"] + 96 * v["y"]).tolist()
                self.append(frame, frame, "mask", [positions], 7)
            return
        prev, self.prev = self.prev, line
        if prev not in (41, 45, 49, 52, 54, 57, 59, 61, 63, 67):
            return
        v = frame.f_locals
        if prev == 41:
            key, data = "disc", [xy(v["a"]), int(v["k"])]
        elif prev == 45:
            points = v["c"] + v["h"] * policy.Q
            key, data = "scores", [v["g"].tolist(), [xy(z) for z in points]]
        elif prev == 49:
            key, data = "choose", [int(v["j"]), int(v["end"] - v["k"])]
        elif prev == 67:
            key, data = "clip", [v["act"].tolist()]
        else:
            # Line 54 combines an elif guard and an assignment. A jump
            # into the next guard means the assignment was not executed.
            if prev == 54 and line != 62:
                return
            key = {52:"push", 54:"align", 57:"free", 59:"approach",
                   61:"around", 63:"escape"}[prev]
            data = [xy(v["c"] + v["h"] * v["p"])]
        self.append(frame, frame, key, data, prev)

    def drain(self):
        out, self.pending = self.pending, []
        return out


class Session:
    def __init__(self, world):
        self.env = Environment(world)
        self.episode = install(self.env)
        self.visits = Visits()
        self.job = None

    def reset(self, seed):
        if self.job is not None:
            self.job.close()
        self.visits.drain()
        self.visits.prev = 0
        self.job = self.episode(int(seed))
        return self.advance()

    def advance(self):
        kind = next(self.job)
        local = self.job.gi_frame.f_locals
        out = dict(kind=kind, issued=self.env.count, events=self.visits.drain())
        if kind == "action":
            out["target"] = local["action"].tolist()
        if kind == "step":
            out.update(coverage=float(local["info"]["coverage"]), reward=float(local["reward"]),
                       terminated=bool(local["terminated"]), truncated=bool(local["truncated"]))
            if out["terminated"] or out["truncated"]:
                try:
                    next(self.job)
                except StopIteration as done:
                    out["end"] = done.value
                    self.job = None
                else:
                    raise RuntimeError("Expected evaluator completion")
        return json.dumps(out, allow_nan=False)


json.dumps({"python": sys.version.split()[0], "numpy": np.__version__})
