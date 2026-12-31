"""Observable execution of the board's CLASSIC branch and InvertedPendulum-v5."""
import ast
import base64
import dis
import json
from pathlib import Path
import sys
from types import ModuleType

import mujoco
import numpy as np

# The task runs with render_mode=None. The separate canvas observes state, never pixels.
render = ModuleType("gymnasium.envs.mujoco.mujoco_rendering")
render.MujocoRenderer = mujoco.NoRenderer
sys.modules[render.__name__] = render
import gymnasium as gym
from gymnasium.envs.mujoco import MujocoEnv
from gymnasium.envs.mujoco.inverted_pendulum_v5 import InvertedPendulumEnv as Env
from gymnasium.wrappers import TimeLimit

TASK = "inverted-pendulum"
FIRST = 851027616
MAIN = "tantansir.py"
COMMON = "common.py"
BASE = "gymnasium/envs/mujoco/"
SOURCES = {p: Path("/" + p).read_text() for p in (MAIN, COMMON, "mujoco.py", "bridge.py")}
for filename in (BASE + "inverted_pendulum_v5.py", BASE + "mujoco_env.py",
                 "gymnasium/wrappers/common.py", BASE + "assets/inverted_pendulum.xml"):
    SOURCES[filename] = Path("/deps", filename).read_text()
SOURCE = compile(SOURCES[MAIN], MAIN, "exec")
GAINS = ast.literal_eval(ast.parse(SOURCES[MAIN]).body[0].value.body.right)
assert GAINS == [0, 3, 1, 1]
MON = sys.monitoring
SLOT = MON.PROFILER_ID
EV = MON.events


def load(name):
    if name != MAIN:
        raise ValueError("Unexpected entry")
    scope = {}
    exec(SOURCE, scope)
    return scope["play"]


def prepare():
    # Leave the entry bytecode alone. Add generator boundaries immediately after
    # five completed assignments of common.episode. Keep the original comparison.
    tree = ast.parse(SOURCES[COMMON], COMMON)
    spec = next(n for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", None) == "CLASSIC")
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "episode")
    portion = next(n for n in fn.body if isinstance(n, ast.If) and n.lineno == 103)
    fn.body = fn.body[:4] + [portion]
    tree.body = [spec, fn]
    sites = {(105, "disc"): "setup", (107, "a"): "raw", (108, "a"): "action",
             (109, "ret"): "reward", (113, "ok"): "judge"}
    command = next(n for n in ast.walk(portion) if isinstance(n, ast.Assign) and n.lineno == 108)
    command = compile(ast.Expression(command.value), COMMON, "eval")

    class Observe(ast.NodeTransformer):
        def at(self, n, target):
            tag = sites.pop((n.lineno, getattr(target, "id", None)), None)
            if tag:
                return [n, ast.copy_location(ast.Expr(ast.Yield(ast.Constant(tag))), n)]
            return n

        def visit_Assign(self, node):
            return self.at(node, node.targets[0])

        def visit_AugAssign(self, node):
            return self.at(node, node.target)

    program = ast.fix_missing_locations(Observe().visit(tree))
    if sites:
        raise RuntimeError("Wrong common.episode")
    scope = {"np": np, "load": load}
    exec(compile(program, COMMON, "exec"), scope)
    if scope["CLASSIC"][TASK] != ("InvertedPendulum-v5", 950.):
        raise RuntimeError("Wrong threshold")
    return scope["episode"], command


episode, CLIP = prepare()
PLAY = load(MAIN).__code__
MATMUL, = [op.offset for op in dis.get_instructions(PLAY)
           if op.opname == "BINARY_OP" and op.argrepr == "@"]


def statement(file, text):
    line, = [i for i, source in enumerate(SOURCES[file].splitlines(), 1) if source.strip() == text]
    return line


TICK = statement("mujoco.py", "sample = physical.tick(float(data.ctrl[0])).to_py()")
MANUAL = statement("bridge.py", "action[0] = self.substitute")
MOTOR = statement(BASE + "mujoco_env.py", "mujoco.mj_step(self.model, self.data, nstep=n_frames)")


class Trace:
    def __init__(self):
        self.rows = None
        MON.use_tool_id(SLOT, "Inverted pendulum observations")
        for kind, callback in ((EV.PY_START, self.start), (EV.INSTRUCTION, self.instruction),
                               (EV.PY_RETURN, self.returned), (EV.LINE, self.line)):
            MON.register_callback(SLOT, kind, callback)
        MON.set_local_events(SLOT, PLAY, EV.PY_START | EV.INSTRUCTION | EV.PY_RETURN)
        for fn in (Env.reset_model, Env._get_obs, Env.step, TimeLimit.step):
            MON.set_local_events(SLOT, fn.__code__, EV.PY_RETURN)
        MON.set_local_events(SLOT, MujocoEnv._step_mujoco_simulation.__code__, EV.LINE)
        MON.set_local_events(SLOT, mujoco.mj_step.__code__, EV.LINE)
        self.tick_at = None
        self.change_at = None

    def emit(self, frame, key, data, execution_line=None):
        path, f = [], frame
        while f is not None:
            code = f.f_code
            path.append("play" if code is PLAY else code.co_qualname)
            if code is episode.__code__:
                break
            f = f.f_back
        if not f:
            raise RuntimeError("Missing episode frame")
        path.reverse()
        file = frame.f_code.co_filename.removeprefix("/deps/").removeprefix("/")
        self.rows.append({"key": key, "file": file, "line": execution_line or frame.f_lineno, "path": path, "data": data})

    def start(self, code, offset):
        if self.rows is not None:
            f = sys._getframe(1)
            self.emit(f, "read", f.f_locals["o"].tolist())

    def instruction(self, code, offset):
        if offset == MATMUL and self.rows is not None:
            self.emit(sys._getframe(1), "gains", GAINS)

    def line(self, code, line):
        if code is mujoco.mj_step.__code__:
            if line != TICK:
                return MON.DISABLE
            if self.rows is not None:
                self.tick_at = line
            return
        if code is Session.override.__code__:
            if line != MANUAL:
                return MON.DISABLE
            self.change_at = line
            return
        if line != MOTOR:
            return MON.DISABLE
        if self.rows is not None:
            f = sys._getframe(1)
            self.emit(f, "motor", float(f.f_locals["self"].data.ctrl[0]))

    def tick(self, frame, count, sample):
        # Position is the executed physical.tick call, value is the sample it returned.
        if self.tick_at is None:
            raise RuntimeError("Missing tick event")
        self.emit(frame, "tick" + str(count), sample, self.tick_at)
        self.tick_at = None

    def returned(self, code, offset, value):
        if self.rows is None:
            return
        f = sys._getframe(1)
        if code is PLAY:
            self.emit(f, "raw", float(value))
        elif code is Env.reset_model.__code__:
            self.emit(f, "reset", value.tolist())
        elif code is Env._get_obs.__code__:
            # reset_model is reported once, at its own return.
            if f.f_back.f_code is Env.step.__code__:
                self.emit(f, "sensor", value.tolist())
        elif code is Env.step.__code__:
            self.emit(f, "health", [int(value[1]), bool(value[2])])
        elif code is TimeLimit.step.__code__:
            env = f.f_locals["self"]
            self.emit(f, "limit", [env._elapsed_steps, env._max_episode_steps, bool(value[3])])


TRACE = Trace()
ORDER = ["read", "gains", "raw", "action", "motor", "tick1", "tick2", "sensor", "health", "limit", "reward"]


class Session:
    def __init__(self, seed):
        if not FIRST <= seed < FIRST + 500:
            raise ValueError("Choose one of the 500 leaderboard starts")
        self.seed = seed
        self.job = episode((TASK, MAIN, seed))
        self.step = 0
        self.ended = False
        self.result = None
        self.substitute = None
        self.pending = False

    def override(self):
        # The scored instance is never passed here. Replace just the physical
        # input of this one decision in the second world, after clipping.
        action = self.job.gi_frame.f_locals["a"]
        old = action.item()
        TRACE.change_at = None
        action[0] = self.substitute
        self.substitute = None
        if TRACE.change_at is None:
            raise RuntimeError("Missing intervention event")
        return [{"key": "manual", "file": "bridge.py", "line": TRACE.change_at,
                 "path": [sys._getframe(1).f_code.co_qualname, sys._getframe().f_code.co_qualname],
                 "data": [old, action.item()]}]

    def close(self):
        if not self.ended:
            f = self.job.gi_frame
            if f and "env" in f.f_locals:
                f.f_locals["env"].close()
            self.job.close()
            self.ended = True

    def segment(self):
        if self.ended:
            raise RuntimeError("Episode ended")
        if self.pending and self.substitute is not None:
            self.pending = False
            return self.override()
        TRACE.rows = []
        mujoco.listener = TRACE.tick
        try:
            name = next(self.job)
            frame = self.job.gi_frame
            local = frame.f_locals
            self.pending = name == "action"
            if name == "setup":
                if local["env"].spec.max_episode_steps != 1000 or local["disc"]:
                    raise ValueError("Unexpected Gymnasium spec")
                TRACE.emit(frame, name, self.seed)
            elif name == "action":
                TRACE.emit(frame, name, local["a"].item())
            elif name == "reward":
                self.step += 1
                TRACE.emit(frame, name, [self.step, local["ret"]])
            elif name == "judge":
                TRACE.emit(frame, name, bool(local["ok"]))
                try:
                    next(self.job)
                    raise RuntimeError("Expected a final result")
                except StopIteration as final:
                    self.ended = True
                    self.result = final.value
            elif name != "raw":
                raise RuntimeError("Unknown phase")
            return TRACE.rows
        finally:
            TRACE.rows = None
            mujoco.listener = None

    def advance(self, target=None):
        if target is None:
            return self.segment()
        rows = []
        while not self.ended and self.step < min(int(target), 1000):
            rows.extend(self.segment())
        if not self.ended:
            f = self.job.gi_frame.f_locals
            if f.get("term", False) or f.get("trunc", False):
                rows.extend(self.segment())
        return rows


MON.set_local_events(SLOT, Session.override.__code__, EV.LINE)


def encode(rows):
    return base64.b64encode(rows.astype("<f8", copy=False).tobytes()).decode("ascii")


def decode(data):
    return np.frombuffer(base64.b64decode(data, validate=True), "<f8").reshape(-1, 4)


def profile(ops):
    return [[op[k] for k in ("key", "file", "line", "path")] for op in ops]


def measure(seed):
    sim = Session(seed)
    first = sim.segment()
    assert [op["key"] for op in first] == ["reset", "setup"]
    before = first[0]["data"]
    count, visits, examples = 0, len(first), {"reset": profile(first)}
    rows = np.empty((1000, 20), "<f8")
    while not sim.ended:
        policy = sim.segment()
        if sim.ended:
            assert policy[0]["key"] == "judge" and len(policy) == 1
            examples["last"] = profile(policy)
            visits += 1
            break
        ops = policy + sim.segment() + sim.segment()
        assert [op["key"] for op in ops] == ORDER
        if count < 2:
            examples[str(count+1)] = profile(ops)
        visits += len(ops)
        obs, gains, raw, a, motor, half, stop, after, health, limit, score = [op["data"] for op in ops]
        assert obs == before and gains == GAINS and a == motor == half[5] == stop[5]
        assert after == stop[:4] and limit[0] == score[0] == sim.step == count + 1
        assert abs(stop[4] - half[4] - .02) < 1e-12
        rows[count] = [*obs, raw, a, *half[:4], *after, stop[5], stop[6], *health, limit[2], stop[4]]
        count += 1
        before = after
    return {**sim.result, "rows": encode(rows[:count]), "profiles": examples, "visits": visits}


def controls(env):
    scope = {"env": env, "np": np, "disc": False}

    def command(x):
        scope["a"] = x
        return eval(CLIP, scope)

    return command


def fixed(data):
    # The fixed-input worker never runs the live controller or its dynamics first.
    obs = decode(data)
    play = load(MAIN)
    with gym.make("InvertedPendulum-v5") as env:
        command = controls(env)
        rows = np.empty((len(obs), 2), "<f8")
        for i, o in enumerate(obs):
            raw = play(o)
            rows[i] = raw, command(raw).item()
        return encode(rows)


def branch(seed, step, strength):
    if not FIRST <= seed < FIRST + 500 or not 0 <= step < 1000 or not -3 <= strength <= 3:
        raise ValueError("Invalid trial command")
    # Both worlds run reset and the policy from the selected seed. Return only
    # the branch point and the next policy call. Never compute a future verdict.
    job = Session(seed)
    job.segment()
    while job.step < step and not job.ended:
        job.segment()
    if job.ended or job.step != step:
        raise RuntimeError("Cannot branch here")
    job.substitute = strength
    rows = job.segment() + job.segment() + job.segment()
    if [r["key"] for r in rows] != ["read", "gains", "raw", "action", "manual"]:
        raise RuntimeError("Invalid command sequence")
    return job, rows


live = None
trial = None


def dispatch(cmd):
    global live, trial
    kind = cmd["kind"]
    if kind == "sources":
        return {"files": SOURCES, "versions": [sys.version.split()[0], np.__version__, gym.__version__]}
    if kind == "branch":
        seed, step, force = int(cmd["seed"]), int(cmd["step"]), float(cmd["strength"])
        if live is None or live.seed != seed or step > live.step:
            raise ValueError("Run the scored prefix first")
        if trial:
            trial.close()
        trial, events = branch(seed, step, force)
        return events
    if kind in ("measure", "fixed"):
        if live:
            raise RuntimeError("Use a dedicated measurement worker")
        return measure(int(cmd["seed"])) if kind == "measure" else fixed(cmd["input"])
    if kind == "reset":
        if live:
            live.close()
        if trial:
            trial.close()
            trial = None
        live = Session(int(cmd["seed"]))
        return live.segment()
    if kind == "advance":
        sim = trial if cmd.get("trial") else live
        return sim.advance(cmd.get("target"))
    raise ValueError("Unsupported operation")


def request(raw):
    return json.dumps(dispatch(json.loads(raw)), separators=(",", ":"), allow_nan=False)
