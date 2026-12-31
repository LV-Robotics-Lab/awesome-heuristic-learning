"""Extract the published offline supervisors and yield at actual calls.
The only simulator observations returned to a rule come from sensors.sample.
"""
import ast
import copy
import json
import math
import sys
import tomllib
import types

import numpy as np
import arena


def module(files, path, name, select=None):
    mod = types.ModuleType(name)
    sys.modules[name] = mod
    tree = ast.parse(files[path], filename=path)
    if select is not None:
        tree.body = [n for n in tree.body if getattr(n, "name", "") in select or
                     (isinstance(n, ast.Assign) and n.targets[0].id in select)]
        mod.__dict__.update(globals())
    exec(compile(tree, path, "exec"), mod.__dict__)
    return mod


paths = {}
stack = []


def count(name, n=1):
    k = " › ".join([*stack, name])
    paths[k] = paths.get(k, 0) + n


def invoke(name, fn, *args, **kwargs):
    count(name)
    stack.append(name)
    try:
        return fn(*args, **kwargs)
    finally:
        stack.pop()


def nested(name, gen):
    count(name)
    stack.append(name)
    try:
        return (yield from gen)
    finally:
        stack.pop()


def snapshot(pos, **kw):
    a = dict(pos=pos, owner=" › ".join(stack), calls=list(paths.items()), tick=world.tick,
             block=world.xyz, began=world.began, target=world.target,
             enter=world.window.enter, verified=world.window.first, **kw)
    paths.clear()
    return a


def decision(agent, action, caller):
    # The generator is suspended on the exact yield which supplied this request.
    frame = agent.gi_frame
    name = frame.f_code.co_name
    count(caller+" › "+name)
    return snapshot(frame.f_lineno, action=action, policy=name)


class Instrument(ast.NodeTransformer):
    """The supervisor stays untouched. Pause the dispatcher and session on I/O."""
    def visit_Call(self, node):
        key = ast.unparse(node.func)
        self.generic_visit(node)
        yielding = {"session.request": "Session.request", "session.finish": "Session.finish",
                    "w.advance": "World.advance", "w.move": "World.move"}
        logged = {"sensors.sample", "self.status", "session.status", "copy.deepcopy"}
        if key in yielding:
            wrapped = ast.Call(ast.Name("nested", ast.Load()), [ast.Constant(yielding[key]), node], [])
            return ast.copy_location(ast.YieldFrom(wrapped), node)
        if key in logged:
            wrapped = ast.Call(ast.Name("invoke", ast.Load()), [ast.Constant(key), node.func, *node.args], node.keywords)
            return ast.copy_location(wrapped, node)
        return node

    def visit_Return(self, node):
        self.generic_visit(node)
        if node.lineno == 224:
            done = ast.parse("yield snapshot(224, last=True, report=self.report)").body[0]
            return [ast.copy_location(done, node), node]
        return node

    def after(self, node):
        self.generic_visit(node)
        extra = self.observations.get(node.lineno)
        if not extra:
            return node
        marker = ast.parse("yield " + extra).body[0]
        return [node, ast.copy_location(marker, node)]

    visit_Assign = after
    visit_AugAssign = after


def compile_stops(files, path, names, observations):
    tree = ast.parse(files[path], path)
    tree.body = [n for n in tree.body if getattr(n, "name", "") in names or
                 (isinstance(n, ast.Assign) and n.targets[0].id in names)]
    tool = Instrument()
    tool.observations = observations
    tool.visit(tree)
    exec(compile(ast.fix_missing_locations(tree), path, "exec"), globals())


def install(bundle, geo):
    global config, geometry, roster, controller, sensors, evaluation, supervise, tape
    files = json.loads(bundle)
    geometry = json.loads(geo)
    config = tomllib.loads(files["configs/exp001.toml"])
    roster = {row["id"]: row for row in json.loads(files["timed-v1/roster.json"])["cases"]}
    assert len(roster) == 100
    controller = module(files, "src/robot_lab/controller.py", "pick_controller")
    sensors = module(files, "sensors.py", "pick_sensors")
    # These definitions use a simple product of the eight corner signs.
    from itertools import product
    globals()["product"] = product
    evaluation = module(files, "src/robot_lab/evaluation.py", "pick_eval", {"SIGNS", "inside", "Window"})
    supervise = module(files, "rules/supervisor_b.py", "pick_rule").supervise
    tape = module(files, "retry_probe.py", "pick_probe", {"tape"}).tape

    # Log real low-level calls while the 800 targets are generated.
    act = controller.Scripted.act
    controller.Scripted.act = lambda *a: invoke("Scripted.act", act, *a)
    phase = controller.Schedule.phase
    controller.Schedule.phase = lambda *a: invoke("Schedule.phase", phase, *a)
    compile_stops(files, "workcell.py",
                  {"Session", "HZ", "PICK", "RELEASED", "DEADLINE", "SENSING", "READS"}, {
        156: "snapshot(156, sensor=tool, reading=reading, captured=arrived)",
        175: "snapshot(175, ends=arrived+PICK)",
        177: "snapshot(177, stop=tool, stopped=w.tick)",
        202: "snapshot(202, delivery=verified)",
    })
    compile_stops(files, "timed.py", {"pickup", "play", "ARMS"}, {
        47: "snapshot(47, arm=arm)",
        48: "decision(agent, action, 'next')",
        55: "snapshot(55, wait=ticks)",
        57: "snapshot(57, wait=ticks)",
        58: "snapshot(58, reply=reply)",
        64: "snapshot(64, earliest=earliest)",
        65: "decision(agent, action, 'send')",
    })
    return json.dumps([{"id": key, "offset": row["offset_mm"], "seed": str(row["seed"])}
                       for key, row in sorted(roster.items())])


def values(buf):
    return np.frombuffer(buf.to_py(), dtype="<f8").reshape(-1, 12)


class Bench:
    def __init__(self, offset_mm, audit):
        self.tick = 0
        self.window = evaluation.Window(HZ)
        self.events = []
        self.began = self.target = None
        self.audit = audit
        self.corners = evaluation.SIGNS * geometry["geoms"][geometry["block"]]["half"]
        goal = geometry["goal"]
        self.goal = (np.array(goal["p"]), np.array(goal["R"]).reshape(3, 3),
                     np.array(goal["half"]), config["geometry_epsilon_m"])
        row = values(invoke("arena.reset", arena.reset, offset_mm))[0]
        self.measure(row)

    def measure(self, row):
        self.xyz = tuple(map(float, row[:3]))
        ok = evaluation.inside(self.corners, row[:3], row[3:].reshape(3, 3), *self.goal)
        if ok != (self.window.enter is not None):
            self.events.append((self.tick, "enter" if ok else "exit"))
        if self.window.update(self.tick, ok):
            self.events.append((self.tick, "verified"))

    def move(self, x):
        self.target = x
        commands = invoke("tape", tape, config, x)
        assert commands.shape == (800, 5)
        invoke("arena.commands", arena.commands, commands)
        self.began = self.tick
        yield snapshot(79, targets=len(commands))

    def advance(self, ticks):
        remaining = min(ticks, DEADLINE - self.tick)
        while remaining:
            # Keep every interval for the judge, even at maximum display speed.
            end = stack[-2] == "Session.finish"
            n = min(remaining, 500 if self.audit else 125 if end else 20)
            rows = values(invoke("arena.step", arena.step, n))
            assert len(rows) == n
            count("arena.step › mj_step", n)
            count("arena.step › mj_forward", n)
            for row in rows:
                self.tick += 1
                self.measure(row)
            count("measure › inside", n)
            count("measure › Window.update", n)
            remaining -= n
            yield snapshot(90, steps=n, monitoring=end)


def World(*, start):
    # One branch runs at a time. Carry forward the actual state and judge history.
    assert start is world and world.tick == PICK
    return start


def program(k, view, arm, audit):
    global world
    row = roster[k]
    assert view in ("clear", "partial") and arm in ARMS
    stack.append("prepare")
    world = Bench(row["offset_mm"], audit)
    yield snapshot(98, offset=row["offset_mm"])
    yield from nested("World.move", world.move(0))
    yield from nested("World.advance", world.advance(PICK))
    world.verified = world.window.first
    stack.pop()
    session = invoke("Session", Session, world, view, row["seed"])
    yield from nested("play", play(session, arm))


def start(k, view, arm, audit):
    global runner
    if "runner" in globals():
        runner.close()
    stack.clear()
    paths.clear()
    runner = program(k, view, arm, audit)


def advance():
    return json.dumps(next(runner), separators=(",", ":"), allow_nan=False)
