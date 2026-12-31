"""Pause Liu's original Python between actual computations.

The pinned source file remains unchanged on disk. Its instrumented AST is
used by the UI and by compare.mjs. A second uninstrumented instance exists
only when the checker requests it. No labels or future state reach either.
"""
import ast
import json
from pathlib import Path

import numpy as np


# Stop after these assignments. Return expressions in every generator also
# produce a stop, after evaluation. A comprehension calling cap 39 times
# must remain a comprehension, so count its calls in the unpaused helper.
STOPS = {
    433: "errors", 186: "self.delta", 43: "e", 53: "u", 59: "u",
    72: "u", 203: "u", 420: "self.bias", 424: "self.bias",
    492: "self.earlier", 471: "selected", 526: "first", 527: "second",
    578: "self.before", 655: "self.reference", 631: "first", 632: "second",
    673: "cost", 679: "selected", 702: "self.last_sample",
}
HELPERS = {"to_action", "drive", "adjust", "choose", "rank", "readjust", "rank_update",
           "spread_digits", "shape_onset", "burst_score", "burst", "approach"}
scores = {451, 511, 615, 673}
indices = {471, 526, 527, 631, 632, 679}
samples = {433, 186, 43, 492, 578, 655, 702}
deltas = {301, 420, 424, 476, 528, 558, 607, 633, 684}
muscle = np.zeros(39, dtype=np.float64)
action = np.zeros(39, dtype=np.float32)
excitation = np.zeros(39, dtype=np.float32)
obs = np.zeros(115, dtype=np.float32)
tips = np.zeros((5, 3), dtype=np.float64)
goals = np.zeros((5, 3), dtype=np.float64)
gates = []
clips = 0
spans = {}


def branch(line, value):
    gates.append((line, bool(value)))
    return value


def count_clip():
    global clips
    clips += 1


class Suspend(ast.NodeTransformer):
    def visit_Call(self, node):
        self.generic_visit(node)
        f = node.func
        if ((isinstance(f, ast.Attribute) and f.attr == "step")
                or (isinstance(f, ast.Name) and f.id in HELPERS)):
            return ast.copy_location(ast.YieldFrom(node), node)
        return node

    def visit_If(self, node):
        self.generic_visit(node)
        node.test = ast.copy_location(ast.Call(ast.Name("_branch", ast.Load()),
                                               [ast.Constant(node.lineno), node.test], []), node.test)
        return node

    def stop(self, node, expr):
        spans[node.lineno] = node.end_lineno
        read = ast.parse(expr, mode="eval").body
        index = ast.Name("i", ast.Load()) if node.lineno == 72 else ast.Constant(None)
        return ast.copy_location(ast.Expr(ast.Yield(ast.Tuple(
            [ast.Constant(node.lineno), read, index], ast.Load()))), node)

    def statements(self, node):
        self.generic_visit(node)
        if node.lineno in STOPS:
            return [node, self.stop(node, STOPS[node.lineno])]
        return node

    visit_Assign = visit_AugAssign = statements

    def visit_Return(self, node):
        if node.lineno == 13:
            return [ast.copy_location(ast.parse("_count_clip()").body[0], node), node]
        self.generic_visit(node)
        # Evaluate exactly once, then suspend before handing the same object
        # to the caller. This also preserves the original super() cells.
        v = ast.copy_location(ast.Assign([ast.Name("_v", ast.Store())], node.value), node)
        ret = ast.copy_location(ast.Return(ast.Name("_v", ast.Load())), node)
        return [v, self.stop(node, "_v"), ret]


def prepare(source, verify):
    global namespace, original
    namespace = dict(__file__="/myo/hand.py", __name__="hand",
                     _branch=branch, _count_clip=count_clip)
    original = dict(namespace) if verify else None
    if original is not None:
        exec(compile(source, namespace["__file__"], "exec"), original)
    tree = Suspend().visit(ast.parse(source))
    ast.fix_missing_locations(tree)
    exec(compile(tree, namespace["__file__"], "exec"), namespace)
    assert STOPS.keys() <= spans.keys() and len(spans) == 49, sorted(spans)
    addresses = {k: globals()[k].ctypes.data for k in
                 ["tips", "goals", "action", "muscle", "excitation", "obs"]}
    tables = {}
    for k in ("DRIFT", "RISK", "COMMANDS", "NEXT_DRIFT", "NEXT_RISK", "NEXT_PULSES",
              "BURST_MOTION", "BURST_SPREAD"):
        a = namespace[k]
        assert a.dtype == np.float64 and a.flags.c_contiguous
        tables[k] = [a.ctypes.data, a.size]
    return json.dumps(dict(spans=spans, addresses=addresses, tables=tables, numpy=np.__version__))


def restart(seed, bounds):
    global policy, direct, stream, clips
    policy = namespace["Controller"]()
    direct = original["Controller"]() if original is not None else None
    stream = None
    clips = 0
    gates.clear()
    rng = np.random.default_rng(int(seed))
    for i, (lo, hi) in enumerate(json.loads(bounds)):
        goals[i] = rng.uniform(lo, hi)
    for a in (action, excitation, muscle, obs):
        a.fill(0)


def begin():
    global stream, clips
    assert stream is None
    clips = 0
    gates.clear()
    stream = policy(obs)


def advance():
    global stream, clips
    try:
        line, value, i = next(stream)
    except StopIteration as stop:
        action[:] = stop.value
        stream = None
        if direct is not None:
            check = direct(obs.copy())
            if not np.array_equal(check, action):
                raise AssertionError("Trace changed command at tick " + str(policy.tick))
        return ""
    f, path = stream, []
    while f is not None:
        path.append(f.gi_code.co_qualname)
        f = f.gi_yieldfrom
    if line in scores:
        kind, data = "cost", [float(value.min()), float(value.max()), value.tolist()]
    elif line in indices:
        kind, data = "index", int(value)
    elif line in samples:
        kind, data = "offset", np.round(np.asarray(value).reshape(5, 3) * 1000, 3).tolist()
    elif line in (17, 434):
        kind, data = "action", None
        action[:] = value
    else:
        kind, data = ("delta" if line in deltas else "drive"), i
        muscle[:] = value
    msg = json.dumps([line, path, clips, gates, kind, data], allow_nan=False)
    gates.clear()
    clips = 0
    return msg


def stimulate():
    # myosuite/terms/base_action.py applies this map to normalized muscles.
    if not np.isfinite(action).all() or (np.abs(action) > 1).any():
        raise ValueError("Invalid muscle command")
    excitation[:] = 1 / (1 + np.exp(-5.0 * (np.clip(action, -1, 1) - 0.5)))


def distances():
    # Compare in float64 for the environment flag but use the *float32*
    # observation for Liu's stricter per-tip benchmark.
    joint = np.linalg.norm(goals - tips)
    points = 1000.0 * np.linalg.norm(obs[61:76].reshape(5, 3), axis=1)
    return json.dumps([float(joint), points.tolist()])


def same_input():
    """Native observation tape goes to a separate uninstrumented controller."""
    return direct(obs).tolist()
