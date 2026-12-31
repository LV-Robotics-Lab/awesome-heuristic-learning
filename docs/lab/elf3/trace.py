"""Cooperative pauses in the original, verified Python functions.

The source files remain unmodified. Only selected function ASTs in this worker
receive yield points. Their arithmetic, tests and return values stay intact.
"""
import ast
import inspect
import json
from pathlib import Path

import elf_trace as hook
import mujoco
import numpy as np
from eval import gate_a as gate, telemetry
from policy import heuristic_walk as walk, kinematics
from sim import env as sim, perturbations

# Keys encode a file and a line number. A mark after an executed statement
# can inspect its locals. No separate evaluation of a branch or policy.
measure = {
    1119: "env.hz, trial.seed, trial.segments[-1][0]",
    1133: 'int(r["passed"]), r["peak_tilt_deg"], r["min_width_m"]',
    1198: 'int(r["passed"]), -1 if minwidth is None else minwidth, hip',
    2168: "cmd[0], cmd[1], cmd[2], sub",
    2176: "self.motor_dq[6], self.motor_dq[12]",
    2128: "self.obs_tick, self.delay_obs, self.delay_action",
    2139: "self.tick, self.tick+self.delay_action, self.sent[6]",
    2141: "self.action_tick, self.q_ref[6], self.q_ref[12]",
    2185: "d.ctrl[6], d.ctrl[12], self.parallel_nm[0]",
    2186: "d.xfrc_applied[self.pelvis, 0], d.xfrc_applied[self.pelvis, 1]",
    2187: "sub+1, d.qpos[2]",
    2192: "self.held_imu[1][0], self.held_imu[1][1], self.held_imu[2][2]",
    2198: 'recorder.rows["foot_force"][recorder.size-1,0,2], recorder.rows["foot_force"][recorder.size-1,1,2]',
    3262: "vx, vy, wz",
    3293: "int(right), self.phase",
    3306: "self.rescues, rx, ry",
    3324: "self.phase, b",
    3326: "self.speed[0], self.weights[0], self.weights[1]",
    3454: "j, joint[3]",
    3487: "j, moments[3]",
    3506: "self.tau_ff[6], self.tau_ff[12]",
}


def _mark(key, a=0, b=0, c=0, d=0):
    hook.values(float(a), float(b), float(c), float(d))
    return key


def _guard(value):
    yield _mark(1128, int(value))
    return value


def _load(path):
    return ast.parse(path.read_text(), str(path))


def _one(tree, kind, name):
    (item,) = [n for n in ast.walk(tree) if isinstance(n, kind) and n.name == name]
    return item


def _wrap(target, name, label, generator=False):
    proc = getattr(target, name)
    if generator:
        def frame(*args, **kwargs):
            hook.push(label)
            try:
                return (yield from proc(*args, **kwargs))
            finally:
                hook.pop()
    else:
        def frame(*args, **kwargs):
            hook.push(label)
            try:
                return proc(*args, **kwargs)
            finally:
                hook.pop()
    setattr(target, name, frame)


class Pauses(ast.NodeTransformer):
    def __init__(self, offset):
        self.offset = offset

    def visit_Call(self, node):
        self.generic_visit(node)
        if self.offset + node.lineno in (1125, 2184, 2130):
            # The evaluator delegates to Environment.step, which delegates
            # to its outer loop, which delegates to HeuristicWalk.step.
            # Only the actual outer call on a line receives yield from.
            if isinstance(node.func, ast.Attribute) and node.func.attr in ("_outer_loop", "step"):
                return ast.copy_location(ast.YieldFrom(value=node), node)
        return node

    def visit_If(self, node):
        self.generic_visit(node)
        if self.offset + node.lineno == 1128:
            delegate = ast.Call(func=ast.Name(id="_elf_guard", ctx=ast.Load()), args=[node.test], keywords=[])
            node.test = ast.copy_location(ast.YieldFrom(value=delegate), node.test)
        return node

    def _pause(self, node):
        self.generic_visit(node)
        key = self.offset + node.lineno
        if key not in measure:
            return node
        stmt = ast.parse("yield _elf_mark(" + str(key) + ", " + measure[key] + ")").body[0]
        if isinstance(node, ast.Return):
            return [stmt, node]
        return [node, stmt]

    visit_Assign = _pause
    visit_AugAssign = _pause
    visit_Expr = _pause
    visit_Return = _pause


def _instrument(owner, method, unit, scope, offset):
    path = Path(unit.__file__)
    tree = _load(path)
    if scope:
        tree = _one(tree, ast.ClassDef, scope)
    func = _one(tree, ast.FunctionDef, method)
    Pauses(offset).visit(func)
    src = ast.fix_missing_locations(ast.Module(body=[func], type_ignores=[]))
    glob = vars(unit)
    glob.update(_elf_mark=_mark, _elf_guard=_guard)
    ns = {}
    exec(compile(src, str(path), "exec"), glob, ns)
    setattr(owner, method, ns[method])
    _wrap(owner, method, scope+"."+method if scope else method, True)


def _keyboard():
    # Import just the original Controls class. The desktop window, GLFW,
    # process timer and rendering loop are owned by the browser here.
    path = Path("/elf3/viewer/play_keyboard.py")
    node = _one(_load(path), ast.ClassDef, "Controls")
    scope = dict(clip=walk.clip, COMMAND_LIMITS=walk.COMMAND_LIMITS)
    exec(compile(ast.Module(body=[node], type_ignores=[]), str(path), "exec"), scope)
    return scope["Controls"]


Controls = _keyboard()
_instrument(gate, "measure", gate, "", 1000)
_instrument(sim.Environment, "step", sim, "Environment", 2000)
_instrument(sim.Environment, "_outer_loop", sim, "Environment", 2000)
_instrument(walk.HeuristicWalk, "step", walk, "HeuristicWalk", 3000)
for owner, items in (
        (sim.Environment, ("_imu", "_motor_loop", "friction", "push")),
        (gate.Monitor, ("_motor_loop",)),
        (sim, ("quantize_dq", "motor_gains")),
        (mujoco, ("mj_step1", "mj_step2", "mj_rnePostConstraint", "mj_contactForce",
                  "mju_euler2Quat", "mju_mulQuat")),
        (perturbations.Disturbances, ("impact", "noise", "delays", "apply", "push")),
        (walk, ("observe", "inverse", "heading")),
        (walk.HeuristicWalk, ("estimate",)),
        (kinematics.Leg, ("moments",)),
        (telemetry.Telemetry, ("record", "fallen")),
        (gate, ("score",)),
        (Controls, ("key",))):
    for name in items:
        _wrap(owner, name, (owner.__name__ + "." if inspect.isclass(owner) else "") + name)


_keys = []
_root = None


def enqueue(value):
    if not set(value) <= set("WSADQE 123[]PM"):
        raise ValueError("Unknown keyboard command")
    _keys.extend(map(ord, value))


def _free():
    env = sim.Environment(perturbations.Conditions(imu_hz=500), hz=500)
    controls = Controls()
    hook.push("keyboard")
    try:
        yield _mark(1119, env.hz, 0, 0)
        while True:
            while _keys:
                key = _keys.pop(0)
                controls.key(key, env)
                yield _mark(4183, key, controls.magnitude, controls.angle, env.mu[0])
            yield from env.step(controls.cmd)
            stop = env.data.qpos[2] < .78 or env.data.xmat[1, 8] < np.cos(np.deg2rad(30))
            yield _mark(4200, int(stop), env.data.qpos[2], env.data.xmat[1, 8])
            if stop:
                return {"passed": None, "reasons": ["tilt_or_height"]}
    finally:
        hook.pop()


def start(number):
    global _root
    if _root is not None:
        _root.close()
    _keys.clear()
    if not 0 <= number <= 12:
        raise ValueError("Unsupported Gate A row")
    _root = gate.measure((number-1, 500, {}, None)) if number else _free()
    if next(_root) != 1119:
        raise ValueError("Startup point")


def resume():
    try:
        return next(_root)
    except StopIteration as end:
        hook.finished(json.dumps(end.value))
        return 0


def shutdown():
    if _root is not None:
        _root.close()
