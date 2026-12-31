"""Observe five single-line Python policies and Gymnasium 1.4.0 in a dedicated worker."""
import ast
import copy
import json
import math
from pathlib import Path
import sys
import zipfile

import gymnasium as gym
import numpy as np
from gymnasium.envs.classic_control import acrobot, cartpole, continuous_mountain_car, mountain_car, pendulum
from gymnasium.wrappers import TimeLimit

OPTIONS = {
    # First dynamics operation shown with the actual local inputs at the LINE event.
    "cartpole": (cartpole.CartPoleEnv, 187, ("force", "xacc", "thetaacc")),
    "acrobot": (acrobot.AcrobotEnv, 231, ("torque",)),
    "mountaincar": (mountain_car.MountainCarEnv, 138, ("position", "velocity", "action")),
    "mountaincar-cont": (continuous_mountain_car.Continuous_MountainCarEnv, 155, ("position", "velocity", "force")),
    "pendulum": (pendulum.PendulumEnv, 138, ("th", "thdot", "u", "costs")),
}
COMMON = Path("/common.py.txt").read_text()
WRAP = "gymnasium/wrappers/common.py"
MON = sys.monitoring
EV = MON.events
SLOT = MON.PROFILER_ID


def load(task):
    namespace = {}
    name = task + ".py"
    raw = Path("/" + name + ".txt").read_bytes()
    exec(compile(raw, name, "exec"), namespace)
    return namespace["play"]


PLAYS = {task: load(task) for task in OPTIONS}


def prepare():
    # Keep the official CLASSIC branch. Only the evaluator yields, after completed statements.
    module = ast.parse(COMMON, "common.py")
    classic = next(n for n in module.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", None) == "CLASSIC")
    fn = next(n for n in module.body if isinstance(n, ast.FunctionDef) and n.name == "episode")
    branch = next(n for n in fn.body if isinstance(n, ast.If) and n.lineno == 103)
    fn.body = fn.body[:4] + [branch]
    module.body = [classic, fn]
    stops = {(105, "disc"): "reset", (107, "a"): "policy", (108, "a"): "action",
             (109, "ret"): "step", (113, "ok"): "judge"}

    class Pause(ast.NodeTransformer):
        def insert(self, node, target):
            key = stops.pop((node.lineno, getattr(target, "id", None)), None)
            if key:
                return [node, ast.copy_location(ast.Expr(ast.Yield(ast.Constant(key))), node)]
            return node

        def visit_Assign(self, node):
            return self.insert(node, node.targets[0])

        def visit_AugAssign(self, node):
            return self.insert(node, node.target)

    program = ast.fix_missing_locations(Pause().visit(module))
    if stops:
        raise ValueError("Evaluator layout changed")
    space = {"np": np, "load": PLAYS.__getitem__}
    exec(compile(program, "common.py", "exec"), space)
    return space["episode"], space["CLASSIC"]


episode, SPECS = prepare()


def scalar(a):
    return float(a.item()) if isinstance(a, np.ndarray) else float(a)


def state(env):
    return [float(x) for x in env.unwrapped.state]


def filename(code):
    return code.co_filename.removeprefix("/gym.zip/")


def sources(task):
    with zipfile.ZipFile("/gym.zip") as z:
        path = filename(OPTIONS[task][0].step.__code__)
        return {task + ".py": Path("/" + task + ".py.txt").read_text(), "common.py": COMMON,
                path: z.read(path).decode(), WRAP: z.read(WRAP).decode()}


class Trace:
    def __init__(self):
        self.active = False
        self.rows = []
        self.lines = {}
        MON.use_tool_id(SLOT, "Classic Golf")
        for event, fn in [(EV.PY_START, self.start), (EV.PY_RETURN, self.end), (EV.LINE, self.line),
                          (EV.CALL, self.call)]:
            MON.register_callback(SLOT, event, fn)
        for task, (env, first, keys) in OPTIONS.items():
            MON.set_local_events(SLOT, PLAYS[task].__code__, EV.PY_START | EV.PY_RETURN | EV.CALL)
            MON.set_local_events(SLOT, env.reset.__code__, EV.PY_RETURN)
            MON.set_local_events(SLOT, env.step.__code__, EV.PY_RETURN | EV.LINE)
            self.lines[env.step.__code__] = (first, keys)
        for fn in [TimeLimit.step, acrobot.AcrobotEnv._dsdt, acrobot.rk4, acrobot.AcrobotEnv._terminal,
                   pendulum.angle_normalize]:
            MON.set_local_events(SLOT, fn.__code__, EV.PY_RETURN)

    def emit(self, frame, key, data, extra=None):
        f = frame
        path = []
        while f is not None:
            code = f.f_code
            path.append("play" if code.co_name == "<lambda>" else code.co_qualname)
            if code is episode.__code__:
                break
            f = f.f_back
        if not f:
            raise RuntimeError("No evaluator frame")
        path.reverse()
        if extra:
            path.append(extra)
        self.rows.append({"key": key, "file": filename(frame.f_code), "line": frame.f_lineno,
                          "path": path, "data": data})

    def start(self, code, offset):
        if self.active:
            f = sys._getframe(1)
            self.emit(f, "read", f.f_locals["o"].tolist())

    def call(self, code, offset, func, first):
        if self.active and func is sum:
            self.emit(sys._getframe(1), "sum", first.tolist(), "sum")

    def line(self, code, number):
        target, keys = self.lines[code]
        if target != number:
            return MON.DISABLE
        if self.active:
            f = sys._getframe(1)
            local = f.f_locals
            self.emit(f, "integrate", {key: float(local[key]) for key in keys})

    def end(self, code, offset, value):
        if not self.active:
            return
        f = sys._getframe(1)
        name = code.co_name
        if name == "<lambda>":
            self.emit(f, "raw", {"value": float(value), "type": type(value).__name__})
        elif name == "reset":
            self.emit(f, "reset", value[0].tolist())
        elif code is TimeLimit.step.__code__:
            env = f.f_locals["self"]
            self.emit(f, "limit", [env._elapsed_steps, env._max_episode_steps, bool(value[3])])
        elif name == "step":
            self.emit(f, "state", {"obs": value[0].tolist(), "reward": float(value[1]),
                                  "terminal": bool(value[2])})
        elif name == "_dsdt":
            self.emit(f, "slope", [float(x) for x in value[:4]])
        elif name == "rk4":
            self.emit(f, "rk4", value.tolist())
        elif name == "_terminal":
            self.emit(f, "terminal", bool(value))
        elif name == "angle_normalize":
            self.emit(f, "angle", float(value))


TRACE = Trace()


class Session:
    def __init__(self, task, seed):
        if task not in OPTIONS or not (0 <= seed <= 4294967295):
            raise ValueError("Invalid task or start")
        self.task, self.seed = task, seed
        self.job = episode((task, task, seed))
        self.done = False
        self.count = 0
        self.phase = None
        self.env = None

    def close(self):
        self.job.close()
        if self.env is not None and not self.done:
            self.env.close()

    def advance(self):
        if self.done:
            raise RuntimeError("Episode ended")
        TRACE.rows = []
        TRACE.active = True
        try:
            self.phase = next(self.job)
        finally:
            TRACE.active = False
        f = self.job.gi_frame
        v = f.f_locals
        p = {"kind": self.phase}
        if self.phase == "reset":
            self.env = v["env"]
            self.limit = self.env.spec.max_episode_steps
            self.need = v["need"]
            self.discrete = v["disc"]
            p.update(obs=v["o"].tolist(), state=state(self.env), limit=self.limit, need=self.need,
                     env=v["name"], seed=self.seed, task=self.task, discrete=self.discrete)
            TRACE.emit(f, "setup", self.seed)
        elif self.phase == "policy":
            p.update(raw=float(v["a"]))
        elif self.phase == "action":
            p.update(action=scalar(v["a"]))
            TRACE.emit(f, "action", p["action"])
        elif self.phase == "step":
            self.count += 1
            p.update(obs=v["o"].tolist(), state=state(self.env), ret=v["ret"], reward=float(v["r"]),
                     term=bool(v["term"]), trunc=bool(v["trunc"]))
            TRACE.emit(f, "reward", [p["reward"], p["ret"]])
        elif self.phase == "judge":
            TRACE.emit(f, "judge", bool(v["ok"]))
            try:
                next(self.job)
                raise RuntimeError("Unexpected evaluator continuation")
            except StopIteration as end:
                self.done = True
                p.update(end=end.value)
        else:
            raise ValueError(self.phase)
        p.update(step=self.count, events=TRACE.rows)
        return p

    def probe(self, value, n):
        """Compare two fresh futures from exactly the same live observation."""
        if self.phase not in {"reset", "policy", "action", "step"}:
            raise ValueError("Not ready")
        v = self.job.gi_frame.f_locals
        if self.phase == "step" and (v["term"] or v["trunc"]):
            raise ValueError("Already terminal")
        if not math.isfinite(value) or not 1 <= n <= 32:
            raise ValueError("Invalid action or horizon")

        def roll(replace):
            branch = copy.deepcopy(self.env)
            seq = []
            o = v["o"].copy()
            try:
                for i in range(n):
                    raw = value if replace and i == 0 else PLAYS[self.task](o)
                    space = branch.action_space
                    a = int(raw) if self.discrete else np.clip(np.asarray(raw, np.float32).reshape(space.shape),
                                                               space.low, space.high)
                    if not space.contains(a):
                        raise ValueError("Out of range")
                    o, r, term, trunc, info = branch.step(a)
                    seq.append([state(branch), scalar(a), float(r), bool(term), bool(trunc)])
                    if term or trunc:
                        break
            finally:
                branch.close()
            return seq

        before = state(self.env)
        normal, changed = roll(False), roll(True)
        if before != state(self.env):
            raise RuntimeError("Live state changed")
        return {"step": self.count, "before": before, "normal": normal, "changed": changed}


def measure(task, seed):
    """Same phases as the interactive worker, compacted for external per-step comparison."""
    sim = Session(task, seed)
    first = sim.advance()
    assert [e["key"] for e in first["events"]] == ["reset", "setup"]
    trace, visits, profiles = [], 2, {}
    while not sim.done:
        play = sim.advance()
        if play["kind"] == "judge":
            assert play["events"][-1]["key"] == "judge" and play["step"] == len(trace)
            return {"task": task, "start": [first["obs"], first["state"]], "trace": trace,
                    "visits": visits + 1, "profiles": profiles, **play["end"]}
        clip = sim.advance()
        step = sim.advance()
        assert play["kind"] == "policy" and clip["kind"] == "action" and step["kind"] == "step"
        ops = play["events"] + clip["events"] + step["events"]
        if not profiles or len(trace) == 1:
            profiles[str(len(trace))] = [[o["key"], o["file"], o["line"], o["path"]] for o in ops]
        assert ops[0]["key"] == "read" and ops[0]["data"] == (trace[-1][2] if trace else first["obs"])
        assert ops[-1]["key"] == "reward" and ops[-2]["key"] == "limit" and ops[-3]["key"] == "state"
        assert step["step"] == len(trace) + 1 == ops[-2]["data"][0]
        assert ops[-3]["data"]["obs"] == step["obs"] and ops[-3]["data"]["reward"] == step["reward"]
        assert ops[-2]["data"][2] == step["trunc"] and ops[-3]["data"]["terminal"] == step["term"]
        assert play["raw"] == play["events"][-1]["data"]["value"]
        assert clip["events"][0]["data"] == clip["action"]
        visits += len(ops)
        trace.append([play["raw"], clip["action"], step["obs"], step["state"],
                      step["reward"], step["term"], step["trunc"]])


live = None


def dispatch(q):
    global live
    kind = q["kind"]
    if kind == "sources":
        return {"files": sources(q["task"]), "versions": [sys.version.split()[0], np.__version__, gym.__version__]}
    if kind == "measure":
        return measure(q["task"], int(q["seed"]))
    if kind == "fixed":
        task = q["task"]
        play = PLAYS[task]
        env = gym.make(SPECS[task][0])
        disc = hasattr(env.action_space, "n")
        try:
            items = []
            for o in q["obs"]:
                raw = play(np.asarray(o, np.float32))
                a = int(raw) if disc else np.clip(np.asarray(raw, np.float32).reshape(env.action_space.shape),
                                                 env.action_space.low, env.action_space.high)
                items.append([float(raw), scalar(a)])
            return items
        finally:
            env.close()
    if kind == "reset":
        if live:
            live.close()
        live = Session(q["task"], int(q["seed"]))
        return live.advance()
    if kind == "probe":
        # Rewind by actually re-evaluating the selected prefix in a private environment.
        target, value, n = int(q["step"]), float(q["value"]), int(q["n"])
        if not 0 <= target <= live.count:
            raise ValueError("Not an executed state")
        if target == live.count and not live.done:
            return live.probe(value, n)
        temp = Session(live.task, live.seed)
        try:
            temp.advance()
            while temp.count < target:
                temp.advance()
            return temp.probe(value, n)
        finally:
            temp.close()
    if kind == "advance":
        packets = []
        for _ in range(min(max(int(q.get("budget", 1)), 1), 120)):
            if live.done:
                break
            packets.append(live.advance())
            if q.get("oneStep") and packets[-1]["kind"] == "step" and not (
                    packets[-1]["term"] or packets[-1]["trunc"]):
                break
        return packets
    raise ValueError("Invalid operation")


def request(message):
    return json.dumps(dispatch(json.loads(message)), separators=(",", ":"), allow_nan=False)
