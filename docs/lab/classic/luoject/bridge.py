"""Line stepping for Luoject's pinned Python modules. This file adds no flight equations."""
import ast
import inspect
import json
import sys
import textwrap

import numpy as np
import heuristic_lunar_lander as policy
import hl_env
import hl_eval

assert hl_env.backend_name() == "numpy_fallback"


def capture(number, value):
    """Take a snapshot while the containing Python frame is still live."""
    f = sys._getframe(1)
    path = []
    selected = {}
    file = f.f_code.co_filename.split("/")[-1]
    while f and f.f_code in traced:
        path.append(f.f_code.co_name)
        if f.f_code.co_name == "select_action":
            selected = f.f_locals
        if f.f_code.co_name == "rollout":
            break
        f = f.f_back
    assert f and path[-1] == "rollout"
    env = f.f_locals['env']
    if isinstance(value, np.ndarray):
        value = value.tolist()
    return (file, number, path[::-1], value, env.state.tolist(),
            selected.get("scores", np.array([])).tolist())


def read_ref(target):
    obj = ast.parse(ast.unparse(target), mode="eval").body
    return obj


class Stops(ast.NodeTransformer):
    """Clone the function. Yield after assignments, on branches and before returns."""
    def __init__(self, name):
        self.name = name

    def visit_Call(self, node):
        # Dispatch only the three real nested calls in the controller and simulator.
        name = ast.unparse(node.func)
        if (self.name, name) in {
            ("rollout", "select_action"), ("rollout", "env.step"), ("step", "self._shaping")
        }:
            if name == "select_action":
                node.func.id = "_instrumented_select"
            else:
                node.func.attr = "_instrumented_" + node.func.attr
            return ast.copy_location(ast.YieldFrom(node), node)
        return self.generic_visit(node)

    @staticmethod
    def report(node, value):
        return ast.Expr(ast.Yield(ast.Call(ast.Name("_capture", ast.Load()),
                                          [ast.Constant(node.lineno), value], [])))

    def visit_If(self, node):
        self.generic_visit(node)
        if self.name == "rollout" and node.lineno < 35:
            return node
        node.body.insert(0, self.report(node, ast.Constant(True)))
        node.orelse.insert(0, self.report(node, ast.Constant(False)))
        return node

    def visit_Assign(self, node):
        self.generic_visit(node)
        n = node.lineno
        if self.name == "rollout":
            if n < 31:
                return node
            if n == 32:
                arg = ast.parse("params_to_dict(params)", mode="eval").body
                return [node, self.report(node, arg)]
            if n == 37:
                return [node, self.report(node, ast.Name("reward", ast.Load()))]
        return [node, self.report(node, read_ref(node.targets[0]))]

    def visit_AugAssign(self, node):
        self.generic_visit(node)
        return [node, self.report(node, read_ref(node.target))]

    def visit_Return(self, node):
        # Bind once, even for a returned expression such as argmax or the shaping sum.
        var = ast.Name("_result", ast.Load())
        arg = ast.Subscript(var, ast.Constant(1), ast.Load()) if self.name == "step" else var
        return [ast.Assign([ast.Name("_result", ast.Store())], node.value),
                self.report(node, arg), ast.Return(var)]


traced = set()


def clone(fn, **extra):
    text, start = inspect.getsourcelines(fn)
    path = fn.__code__.co_filename
    tree = ast.parse(textwrap.dedent(''.join(text)), filename=path)
    ast.increment_lineno(tree, start - 1)
    Stops(fn.__name__).visit(tree)
    ast.fix_missing_locations(tree)
    scope = dict(fn.__globals__, _capture=capture, **extra)
    exec(compile(tree, path, 'exec'), scope)
    instrumented = scope[fn.__name__]
    traced.add(instrumented.__code__)
    return instrumented


# Leave all five original entry points intact for a direct reference run.
Lander = hl_env.NumpyLunarLander
Lander._instrumented__shaping = clone(Lander._shaping)
Lander._instrumented_step = clone(Lander.step)
rollout = clone(hl_eval.rollout, _instrumented_select=clone(policy.select_action),
                params_to_dict=policy.params_to_dict)


def numeric(value):
    if isinstance(value, np.generic):
        return value.item()
    raise TypeError(type(value).__name__)


class Flight:
    def __init__(self, seed, raw):
        self.generator = rollout(raw, seed)
        self.events = []
        self.path = []
        self.params = None
        self.proposal = self.action = self.tilt = self.thrust = None
        self.scores = []
        self.score = 0.0
        self.done = False
        self.success = False
        self.step = 0
        self.committed = False
        self.next_cycle = False
        self.seed = seed
        while self.next_line() != ("hl_eval.py", 34):
            pass

    def next_line(self):
        if self.next_cycle:
            self.events = []
            self.next_cycle = self.committed = False
            self.proposal = self.action = self.tilt = self.thrust = None
            self.scores = []
        file, n, path, value, state, scores = next(self.generator)
        self.state = state
        if file == "hl_eval.py":
            if n == 31:
                self.path.append(state[:2])
            elif n == 32:
                self.params = value
                value = len(value)
            elif n == 36:
                self.action = value
            elif n == 38:
                self.score = value
            elif n == 39 and not value:
                self.next_cycle = True
            elif n == 44:
                self.score, self.success = value
                self.done = True
                assert next(self.generator, None) is None
        elif file == "heuristic_lunar_lander.py":
            if n in (126, 127, 130):
                self.tilt = value
            elif n in (133, 137):
                self.thrust = value
            if n == 155:
                self.proposal = value
            if scores:
                self.scores = scores
        elif n == 117:
            self.committed = True
            self.step += 1
            self.path.append(state[:2])
        self.events.append([file, n, path, value])
        return file, n

    def advance(self, mode):
        while not self.done:
            file, number = self.next_line()
            if mode == 'phase' and (file, number) in {
                ("heuristic_lunar_lander.py", 155), ("hl_env.py", 117), ("hl_eval.py", 38)
            }:
                break
            if mode == 'line' or (mode == 'step' and self.next_cycle):
                break

    def snapshot(self):
        keys = ("step", "state", "events", "path", "seed", "params", "scores", "tilt",
                "thrust", "proposal", "action", "committed", "score", "done", "success")
        return json.dumps({k: getattr(self, k) for k in keys}, default=numeric,
                          allow_nan=False, separators=(",", ":"))


def dispatch(kind, seed=0, initial=False):
    global flight
    if kind == "reset":
        raw = policy.default_raw() if initial else np.array(json.loads(checkpoint)["raw"])
        flight = Flight(seed, raw)
    else:
        assert kind in ("line", "phase", "step", "finish")
        flight.advance(kind)
    return flight.snapshot()
