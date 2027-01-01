"""Worker-local adapters for the upstream Walker2d-v5 experiment.

The loader verifies the Python modules, config and model before opening them.
The original methods remain callable. Additional generators pause the same
statements in the live actor. Private MPC rollouts use the original gait.
"""

import ast
import inspect
import json
import math
import sys
import types
from pathlib import Path
from types import SimpleNamespace

import numpy as np
from js import cpg_start, cpg_move, cpg_plan, cpg_model

ROOT = Path("/hl_walker")
PATHS = []
ONLINE = False
TRIAL = None


def frame_path(frame):
    names = []
    while frame is not None:
        code = frame.f_code
        if (code.co_filename.startswith("/hl_walker/") or code.co_filename == "/walker2d_v5.py" or
                code.co_qualname.startswith("GymAdapter.")):
            names.append(code.co_qualname.replace("_trace_", ""))
        frame = frame.f_back
    return " › ".join(reversed(names))


def enter(name=None):
    if ONLINE:
        path = frame_path(sys._getframe(1))
        PATHS.append(path + " › " + name if name and path else name or path)


def measure(fn, *args):
    enter(("math." if fn is math.sin else "") + fn.__qualname__)
    return fn(*args)


def private_act(data, residual, fn, obs):
    # Reveal each private decision while keeping its arithmetic uninterrupted.
    if data.route:
        PATHS.append(data.route + fn.__qualname__)
    u = fn(obs)
    if data.route:
        # Copy the values used by the original addition and saturation.
        data.buf[24:30] = u
        data.buf[30:36] = residual
    return u


def stop(key, value):
    path = frame_path(sys._getframe(1))
    item = [key, value, path, PATHS.copy()]
    PATHS.clear()
    return item


# Four 2 ms physics steps per action. The private planner has a separate
# mjModel/mjData and cannot inspect or modify the live walker's state.
class State:
    def __init__(self, model):
        self.buf = np.zeros(36 if isinstance(model, Model) else 24)
        self.qpos = self.buf[:9]
        self.qvel = self.buf[9:18]
        self.ctrl = self.buf[18:24]
        self.steps = 0


class Model:
    @staticmethod
    def from_xml_path(xml):
        assert xml == "/gymnasium/envs/mujoco/assets/walker2d_v5.xml"
        return Model()


def reset_plan(model, data):
    enter("mj_resetData")
    data.steps = 0
    data.buf.fill(0.0)
    data.route = frame_path(sys._getframe(1)) + " › " if ONLINE else ""
    cpg_plan(None)


def plan_step(model, data, frames):
    assert frames == 4
    cpg_plan(data.buf)
    if data.route:
        PATHS.append(data.route + "mj_step")
    data.steps += 1


sys.modules["gymnasium"] = types.ModuleType("gymnasium")
sys.modules["gymnasium"].__file__ = "/gymnasium/__init__.py"
sys.modules["mujoco"] = SimpleNamespace(MjModel=Model, MjData=State,
                                        mj_resetData=reset_plan, mj_step=plan_step)


# Run Gymnasium's original reset, observation, step, reward, and fall tests.
# Replace only the base-class plumbing and spaces, unavailable in Pyodide.
class GymAdapter:
    def __init__(self, xml_file, frame_skip, **kwargs):
        assert frame_skip == 4 and xml_file == "walker2d_v5.xml"
        self.frame_skip = frame_skip
        self.dt = 0.002 * frame_skip
        self.model = SimpleNamespace(nq=9, nv=9)
        self.data = State(self.model)
        self.init_qpos = np.array(cpg_model.to_py(), dtype=np.float64)
        self.init_qvel = np.zeros(9)
        self.render_mode = None

    def reset(self, seed):
        self.np_random = np.random.default_rng(seed)
        return self.reset_model(), self._get_reset_info()

    def set_state(self, qpos, qvel):
        self.data.qpos[:] = qpos
        self.data.qvel[:] = qvel
        self.data.ctrl.fill(0.0)
        enter("mj_resetData")
        enter("mj_forward")
        cpg_start(self.data.buf)

    def do_simulation(self, action, frame_skip):
        assert frame_skip == 4 and action.shape == (6,)
        self.data.ctrl[:] = action
        enter("mj_step")
        cpg_move(self.data.buf)
        enter("mj_rnePostConstraint")


class Pickle:
    def __init__(self, *a, **k):
        pass


def make_environment():
    filename = "/walker2d_v5.py"
    tree = ast.parse(Path(filename).read_text(), filename)
    tree.body = [node for node in tree.body if not isinstance(node, (ast.Import, ast.ImportFrom))]
    scope = dict(np=np, MujocoEnv=GymAdapter, utils=SimpleNamespace(EzPickle=Pickle),
                 Box=lambda **kwargs: None)
    exec(compile(tree, filename, "exec"), scope)
    return scope["Walker2dEnv"]()


# Each site names an original statement by its verified file and exact
# starting line. Values are read after execution, never recomputed actions.
SITES = {
    "envs.py": {
        58: ("reset", "seed"),
        64: ("action", "action.tolist()"),
        65: ("step", "[info['x_velocity'], obs[0], obs[1], bool(terminated)]"),
        66: ("score", "[score, float(reward), float(info['reward_ctrl'])]"),
        70: ("feet", "[step, down, air, len(strikes), effort, bool(terminated or truncated or step == max_steps)]"),
    },
    "cpg.py": {
        42: ("clock", "self.phase"),
        46: ("bias", "(leg, _out)"),
        49: ("linear", "(leg, _out)"),
        53: ("sense", "(obs[0], obs[1], obs[8])"),
        58: ("offsets", "(leg, [fh, fk, fa])"),
        59: ("hip", "(leg, hip)"),
        60: ("knee", "(leg, knee)"),
        61: ("ankle", "(leg, ank)"),
        62: ("pd", "(leg, out[-3:])"),
        80: ("balance", "(leg, _out[0])"),
        97: ("down", "(leg, down, self.down[leg])"),
        100: ("touch", "(leg, err, p['k_td'], self.phase)"),
        116: ("stance", "(leg, hip)"),
        128: ("warp", "(leg, _out)"),
        133: ("cadence", "self.phase"),
        147: ("leg", "(leg, _out[1:])"),
    },
    "fsm.py": {
        40: ("fsm", "(z, pitch, v)"),
        42: ("land", "(self.swing, landed, self.t)"),
        44: ("swap", "self.swing"),
        48: ("timing", "(fold, push)"),
        50: ("swing", "(self.swing, sw)"),
        51: ("support", "(1-self.swing, [st_knee, st_ank])"),
        58: ("torso", "(k//3, u[k])"),
        60: ("flex", "(k//3, u[k])"),
        61: ("extend", "(k//3, u[k+1])"),
        62: ("push", "(k//3, u[k+2])"),
        63: ("elapsed", "self.t"),
    },
    "mpc.py": {
        60: ("velocity", "(int(hit.sum()), float(np.max(np.abs(v))))"),
        62: ("state", "(float(q[1]), float(q[2]), float(v[0]))"),
        78: ("fall", "(float(_out), d.steps)"),
        79: ("forecast", "(float(_out), d.steps)"),
        86: ("initial", "float(best_score)"),
        90: ("zero", "k"),
        93: ("noise", "(k, cand[0].tolist())"),
        96: ("best", "(k+1, float(best_score))"),
        97: ("restore", "self.gait.phase"),
        98: ("residual", "[u.tolist(), best[0].tolist(), float(best_score)]"),
        99: ("next", "self.plan[0].tolist()"),
    },
}


class Stops(ast.NodeTransformer):
    """Delegate calls to sibling trace methods, retaining the Python MRO."""

    def __init__(self, sites):
        self.left = sites.copy()

    def visit_Call(self, node):
        if ((isinstance(node.func, ast.Name) and node.func.id in ("clip", "foot_heights")) or
                (isinstance(node.func, ast.Attribute) and node.func.attr == "sin")):
            node.args.insert(0, node.func)
            node.func = ast.Name(id="_measure", ctx=ast.Load())
        if isinstance(node.func, ast.Attribute):
            method = node.func.attr
            if method in ("act", "advance", "leg_phase", "leg_feedback", "state", "score"):
                # Keep every private scoring rollout and all its decisions
                # uninterrupted. Only its actual return is a suspension point.
                if method == "act" and node.lineno == 72:
                    node.args = [ast.Name(id="d", ctx=ast.Load()),
                                 ast.Name(id="r", ctx=ast.Load()), node.func, *node.args]
                    node.func = ast.Name(id="_private", ctx=ast.Load())
                    return self.generic_visit(node)
                node.func.attr = "_trace_" + method
                return ast.copy_location(ast.YieldFrom(self.generic_visit(node)), node)
        return self.generic_visit(node)

    def visit_FunctionDef(self, node):
        if node.name not in ("rollout", "act", "advance", "leg_phase", "leg_feedback", "state", "score"):
            return node
        node.name = "_trace_" + node.name
        node = self.generic_visit(node)
        node.body.insert(0, ast.parse("_entry()").body[0])
        return node

    def visit(self, node):
        line = getattr(node, "lineno", -1)
        if line not in self.left or not isinstance(node, ast.stmt):
            return super().visit(node)
        key, value = self.left.pop(line)
        probe = ast.parse("yield _stop(" + repr(key) + ", " + value + ")").body[0]
        if isinstance(node, ast.Return):
            assign = ast.Assign(targets=[ast.Name(id="_out", ctx=ast.Store())], value=self.visit(node.value))
            return [ast.copy_location(assign, node), probe, ast.parse("return _out").body[0]]
        return [super().visit(node), probe]


def instrument(module):
    filename = module.__file__
    source = Path(filename)
    scope = vars(module)
    tree = ast.parse(source.read_text(), filename)
    transform = Stops(SITES[source.name])
    tree = ast.fix_missing_locations(transform.visit(tree))
    assert not transform.left, transform.left
    scope.update(_entry=enter, _stop=stop, _measure=measure, _private=private_act)
    # Python's zero-argument super() closes over its defining class. Compile
    # the complete class body with both live and non-instrumented methods.
    source_tree = ast.parse(source.read_text(), filename)
    for old, new in zip(list(source_tree.body), tree.body, strict=True):
        if isinstance(old, ast.ClassDef):
            old.body.extend(item for item in new.body if isinstance(item, ast.FunctionDef)
                            and item.name.startswith("_trace_"))
        elif isinstance(new, ast.FunctionDef) and new.name.startswith("_trace_"):
            source_tree.body.append(new)
    exec(compile(source_tree, filename, "exec"), scope)


from hl_walker.policies import cpg, fsm, mpc, registry
from hl_walker import envs

instrument(cpg)
instrument(fsm)
instrument(mpc)
instrument(envs)

ENV = make_environment()
POLICIES = {"cpg": cpg.CPG, "cpg_warpfb": cpg.CPGWarpFB, "cpg_reset": cpg.CPGReset,
            "fsm": fsm.FSM, "mpc": mpc.MPC}
ACTORS = {}
ACTIVE = None


def instance(name):
    if name not in ACTORS:
        ACTORS[name] = POLICIES[name.split("@")[0]](registry.load_config(name))
    return ACTORS[name]


def row(result):
    return result.as_dict() | dict(speed=result.speed)


def begin(name, seed):
    global TRIAL, ONLINE, ACTIVE
    if TRIAL is not None:
        TRIAL.close()
    PATHS.clear()
    ACTIVE = instance(name)
    TRIAL = envs._trace_rollout(ACTIVE, seed, ENV)
    ONLINE = True
    first = next(TRIAL)
    ONLINE = False
    assert first[0] == "reset"
    return json.dumps(first)


def resume():
    global ONLINE, TRIAL
    ONLINE = True
    try:
        sample = next(TRIAL)
        if sample[0] == "feet" and sample[1][-1]:
            try:
                next(TRIAL)
                raise RuntimeError("unexpected event after the end of the trial")
            except StopIteration as done:
                sample.append(row(done.value))
                TRIAL = None
        return json.dumps(sample, allow_nan=False, default=lambda n: n.item(), separators=(",", ":"))
    finally:
        ONLINE = False


def reference(name, seed):
    assert not ONLINE
    actor = instance(name)
    result = envs.rollout(actor, seed, ENV)
    return json.dumps(row(result), allow_nan=False)


def metadata():
    return json.dumps({"python": sys.version.split()[0], "numpy": np.__version__})


def teacher(name, states):
    """QA only. Consume the native public observation sequence, in order."""
    samples = np.frombuffer(states.to_py(), dtype="<f8").reshape(-1, 18)
    actions = np.empty((len(samples), 6), dtype="<f4")
    actor = instance(name)
    actor.reset()
    for i, q in enumerate(samples):
        obs = np.concatenate((q[1:9], np.clip(q[9:], -10, 10)))
        actions[i] = actor.act(obs)
    return actions.ravel()
