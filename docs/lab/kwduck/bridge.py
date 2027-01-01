"""Cooperative execution of pinned Python sources, with statement-level suspension.

The benchmark still owns observations, actuator estimates, schedules, dynamics
and scoring. Only its unused CLI multiprocessing import is omitted on WebAssembly.
"""
import ast
import json
import sys
from pathlib import Path
from types import ModuleType

import numpy as np

# BAM uses this module for coloured console output. No terminal or shell in the worker.
silent = ModuleType("bam.message")
silent.bright = silent.print_parameter = lambda *a, **k: None
silent.yellow = str
sys.modules["bam.message"] = silent

from sim import DATA, environment, plant
from sim.room import scene
from sim.metrics import track
import walk

bench = ModuleType("sim.bench")
bench.__package__ = "sim"
bench.__file__ = "/duck/sim/bench.py"
tree = ast.parse(Path(bench.__file__).read_text())
tree.body = [s for s in tree.body if not isinstance(s, ast.ImportFrom) or s.module != "concurrent.futures"]
sys.modules[bench.__name__] = bench
exec(compile(tree, bench.__file__, "exec"), vars(bench))


def _value(mark, line, kind, x, key=None):
    yield mark, line, kind, x, key
    return x


def _goals(fn, inputs):
    # Suspend each iteration of the original strict zip in order, without
    # resolving the next target or advancing the physics ahead of the cursor.
    out = []
    for index, args in enumerate(inputs):
        out.append((yield from fn(*args)))
    return tuple(out)


def expression(text):
    return ast.parse(text, mode="eval").body


class Capture(ast.NodeTransformer):
    """Wrap selected AST nodes of the digest-locked source. No control equations here."""
    def __init__(self, tag):
        self.tag = tag

    def pause(self, n, kind, x, key="None"):
        return ast.Expr(ast.Yield(ast.Tuple([ast.Constant(self.tag), ast.Constant(n), ast.Constant(kind),
                                           expression(x), expression(key)], ast.Load())))

    def wrapped(self, n, kind, expr, key="None"):
        return ast.YieldFrom(ast.Call(ast.Name("_value", ast.Load()),
            [ast.Constant(self.tag), ast.Constant(n), ast.Constant(kind), expr, expression(key)], []))

    def visit_FunctionDef(self, node):
        self.generic_visit(node)
        n = node.lineno
        if self.tag == "W" and n in (18, 33, 44, 45):
            node.body.insert(0, self.pause(n, "call", {18: "(g, omega, forward)", 33: "s",
                44: "(x, target, m)", 45: "v"}[n]))
        if self.tag == "B" and n == 41:
            node.body.insert(0, self.pause(n, "call", "x[48]"))
        return node

    def visit_If(self, node):
        self.generic_visit(node)
        k = (self.tag, node.lineno)
        if k in {("W", 20), ("W", 22), ("B", 123), ("B", 125), ("B", 127)}:
            node.test = self.wrapped(node.lineno, "test", node.test)
        return node

    def visit_Assign(self, node):
        n = node.lineno
        if self.tag == "W":
            values = {24: "self.tuning", 25: "self.speed", 26: "a", 27: "self.phase",
                      28: "t", 29: "u", 30: "e", 31: "b", 42: "targets", 48: "y"}
            if n == 42:
                add = node.value
                add.left.left = ast.YieldFrom(add.left.left)
                add.right = ast.YieldFrom(add.right)
            if n == 48:
                node.value = ast.YieldFrom(node.value)
            if n in values:
                return [node, self.pause(n, "assign", values[n])]
        if self.tag == "B":
            if n in (42, 133):
                node.value = ast.YieldFrom(node.value)
            values = {42: "angles", 102: "m.max()", 105: "a", 129: "moving",
                      130: "x", 133: "last", 136: "goal", 137: "prev"}
            if n in values:
                return [node, self.pause(n, "command" if n == 137 else "assign", values[n])]
        if self.tag == "E" and n == 225:
            return [node, self.pause(n, "clock", "(dt, end - self.tick)")]
        return node

    def visit_Expr(self, node):
        n = node.lineno
        if self.tag == "B":
            if n == 108:
                return [node, self.pause(n, "sample", "(t, q, w, g, a, m.max())")]
            if n == 138:
                node.value = ast.YieldFrom(ast.Call(expression("_advance"),
                    [expression("p"), *node.value.args], node.value.keywords))
                return [node, self.pause(n, "advanced", "p.tick")]
        if self.tag == "E" and n == 227:
            node.value = ast.YieldFrom(ast.Call(expression("_integrate"),
                [expression("self"), *node.value.args], node.value.keywords))
        if self.tag == "P" and n in (178, 186):
            return [node, self.pause(n, "motor" if n == 178 else "physics",
                                     "d.ctrl.copy()" if n == 178 else "d.time", "j")]
        return node

    def visit_Return(self, node):
        n = node.lineno
        if self.tag == "W":
            value = node.value
            if n == 34:
                # Keep all original expressions, including the additive drive term.
                pitch = value.elts[2]
                pitch.right = self.wrapped(37, "drive", pitch.right, "s")
                value.elts = [self.wrapped(a.lineno, "joint", a, "s") for a in value.elts]
            elif n == 49:
                value = ast.YieldFrom(value)
            elif n == 51:
                comp = value.args[0]
                value = ast.YieldFrom(ast.Call(expression("_goals"),
                    [comp.elt.func, comp.generators[0].iter], []))
            if n in (34, 46, 49, 51):
                node.value = self.wrapped(n, "return", value)
        if self.tag == "B" and n == 43:
            node.value = self.wrapped(n, "return", node.value)
        return node


def instrument(module, names, mark, **injected):
    tree = ast.parse(Path(module.__file__).read_text())
    selected = []
    for stmt in tree.body:
        if isinstance(stmt, (ast.ClassDef, ast.FunctionDef)) and stmt.name in names:
            selected.append(stmt)
        elif isinstance(stmt, ast.ClassDef):
            selected.extend(fn for fn in stmt.body if isinstance(fn, ast.FunctionDef) and fn.name in names)
    assert {node.name for node in selected} == set(names)
    mod = Capture(mark).visit(ast.Module(selected, []))
    ns = {**vars(module), **injected, "_goals": _goals, "_value": _value}
    exec(compile(ast.fix_missing_locations(mod), module.__file__, "exec"), ns)
    return ns


TracedGait = instrument(walk, ["Gait"], "W")["Gait"]
_integrate = instrument(plant, ["integrate"], "P")["integrate"]
_advance = instrument(environment, ["advance"], "E", _integrate=_integrate)["advance"]
rollout = instrument(bench, ["Scalar", "rollout"], "B", Gait=TracedGait, _advance=_advance)["rollout"]
profiles = {k: environment.Dynamics(**v) for k, v in json.loads((DATA / "mat-fit.json").read_text()).items()
            if k in ("before", "after")}
starts = {k: bench.start(k) for k in ("live15", "live16", "live22")}
surfaces = {"mat": 0.0, "wood": 1.75, "edge": 1.15}
bodies = []


def fixture(slot, setting):
    while len(bodies) <= slot:
        bodies.append(scene.__wrapped__(False))
    p = bodies[slot]
    p.original_reset = setting["original"]
    p.start_x = surfaces[setting["surface"]]
    return p


def run(slot, setting):
    p = fixture(slot, setting)
    return rollout(p, *starts[setting["name"]], profiles[setting["stage"]],
                   setting["arm"], setting["seed"], None)


def encode(value):
    if isinstance(value, np.ndarray):
        return value.tolist()
    if isinstance(value, np.generic):
        return value.item()
    raise TypeError(type(value).__name__)


def dump(x):
    return json.dumps(x, separators=(",", ":"), allow_nan=False, default=encode)


def stack(player):
    chain, joint = [], None
    while hasattr(player, "gi_frame") and player.gi_frame:
        name = player.gi_code.co_name
        if name == "_goals":
            joint = player.gi_frame.f_locals["index"]
        elif name != "_value":
            chain.append(name)
        player = player.gi_yieldfrom
    return chain, joint


class Lane:
    def __init__(self, index, config):
        self.arm = config["arm"]
        self.player = run(index, config)
        self.p = bodies[index]
        self.current = None
        self.result = None
        self.t = 0
        self.count = self.index = 0
        self.path = []
        self.rows = {}
        self.last = {}
        self.obs = {}
        self.ankles = [self.p.m.body(x).id for x in ("ankle_left", "ankle_right")]
        self.until("sample")

    def advance(self):
        if self.result is not None:
            return
        self.count += 1
        try:
            tag, line, kind, value, side = next(self.player)
        except StopIteration as stop:
            self.result = stop.value
            self.current = ["B163", "end", self.result["stop"], None, ["rollout"], None]
            return
        key = tag + str(line)
        if key == "B102":
            self.t = self.player.gi_frame.f_locals["t"]
            self.last, self.rows = self.rows, {}
            self.obs = {}
            self.index = 0
        if kind == "sample":
            t, q, w, g, a, peak = value
            self.path.append(self.p.d.qpos[:7].copy())
            self.obs = dict(g=g, gyro=w, q=q, tilt=a, peak=peak, computed=[])
            value = self.p.d.qpos[2]
        if kind == "drive":
            self.obs["drive"] = value
        if key == "W49":
            self.obs["computed"].append(value)
        if key == "W44":
            self.index += 1
        # Save the most recent actual value and multiplicity, per call site
        # within the current control cycle. Arrays returned by NumPy may alias.
        if isinstance(value, np.ndarray):
            value = value.copy()
        count = 1 if key not in self.rows else self.rows[key][2] + 1
        if kind != "drive":
            self.rows[key] = [kind, value, count, side, self.index-1 if line in (44, 45, 46, 48, 49) and tag == "W" else None]
        self.current = [key, kind, value, side]

    def until(self, mode, target=0):
        if self.result is not None:
            return
        while True:
            self.advance()
            key, kind, *_ = self.current
            if self.result is not None or mode == "line" or (kind == mode and self.t >= target):
                return
            if mode == "hip" and key == "W37" and kind == "joint" and self.current[3] == 1:
                return
            if mode == "beat" and (
                key in ("B108", "B137", "W24", "W27", "W30", "W42", "W51", "E225")
                or (key == "W37" and kind in ("drive", "joint") and self.current[3] == 1)
                or (key in ("W46", "W49") and self.index == 3)
                or (key == "P186" and self.current[3] == 0)
            ):
                return

    def snapshot(self):
        p, d = self.p, self.p.d
        contacts = []
        for hit in d.contact:
            a, b = hit.geom
            if a not in (0, 1):
                a, b = b, a
            if a in (0, 1) and p.m.geom_bodyid[b] in self.ankles:
                foot = self.ankles.index(p.m.geom_bodyid[b])
                contacts.append([foot, a, *hit.pos])
        pp = np.array([*self.path, d.qpos[:7]])
        route = track(pp[:, :2], pp[:, 3:7])
        drive_cm = route[64, 0] * 100 if len(self.path) >= 65 else None
        w, x, y, z = pp[0, 3:7]
        initial_yaw = np.arctan2(2 * (w*z + x*y), 1 - 2 * (y*y + z*z))
        events = self.current if self.result else [*self.current, *stack(self.player)]
        return dict(t=self.t, time=d.time, arm=self.arm, events=self.count,
                    obs=self.obs, rows=self.rows, event=events, result=self.result,
                    p=d.qpos[:3], previous=self.last.get("B137"),
                    initial_yaw=initial_yaw, along=route[-1, 0] * 100, side=route[-1, 1] * 100, yaw=route[-1, 2],
                    measured=drive_cm, contacts=contacts,
                    contact_time=d.time - 0.005 if d.time else 0., queued=len(p.queue),
                    lag=p.cfg.lag, estimate=p.vin, dt=p.m.opt.timestep)


pair = []


def restart(value):
    global pair
    config = json.loads(value)
    seed = config["seed"]
    assert seed is None or seed in range(9281, 9289) or seed in range(431501, 431513)
    assert type(config['original']) is bool
    order = ["start", "scalar"] if config.get("initial") else ["scalar", "no_drive"]
    if order[0] == "start" and seed and seed >= 431501:
        raise ValueError("Initial constants have no published fresh set")
    pair = [Lane(i, dict(config, arm=arm)) for i, arm in enumerate(order)]
    return snapshot()


def snapshot():
    return dump([lane.snapshot() for lane in pair])


def step(mode, target=0):
    assert mode in ("line", "command", "end", "beat", "hip")
    for lane in pair:
        lane.until(mode, target)
    return snapshot()


def hardware():
    """Read-only evaluation of historical sensor packets in a third, flat-floor model."""
    import kwmj
    from hashlib import sha256
    from archive.supervisor import Cycle, tilt
    from sim import physics
    if len(bodies) != 2:
        raise RuntimeError("Start the two walks before scoring telemetry")
    # The archived score uses forward kinematics only. Keep the flat-floor model
    # separate. Reinitialize its state between records, with zero commands.
    apparatus = plant.Plant()
    original = apparatus.m.block.copy()

    def fixture():
        kwmj.reset(apparatus.m.id)
        apparatus.m.block[:] = original
        return apparatus

    file = "/duck/archive/verify.py"
    doc = ast.parse(Path(file).read_text())
    fns = [s for s in doc.body if isinstance(s, ast.FunctionDef) and s.name in ("packet", "rescore")]
    assert len(fns) == 2 and fns[-1].name == "rescore"
    # Expose the variables left by the original checks, after all assertions.
    fns[-1].body.append(ast.Return(expression(
        "(duration, along, gap, passed, decision, events, row, ts)")))
    ns = dict(Cycle=Cycle, tilt=tilt, DATA=DATA, np=np, sha256=sha256,
              Plant=fixture, mj=physics.mj)
    exec(compile(ast.fix_missing_locations(ast.Module(fns, [])), file, "exec"), ns)
    trials = {}
    for name, cfg in json.loads((DATA / "hardware.json").read_text()).items():
        duration, along, gap, passed, decision, events, row, times = ns["rescore"](name, cfg)
        heading = np.rad2deg(np.unwrap(row["yaw"][1:]) - row["yaw"][1])
        forward = (row["position"][1:, :2] - row["position"][1, :2]) @ [
            np.cos(row["yaw"][1]), np.sin(row["yaw"][1])]
        series = np.column_stack([times[1:], 100*forward, heading, row["applied"][1:, 0],
                                  row["joints"][1:, 3], row["joints"][1:, 13]])
        trials[name] = dict(seconds=duration, cm=100*along, longest=gap,
                            passed=passed, decision=decision, events=events, series=series)
    return dump(trials)
