"""Pause at completed expressions in swagshaw's verified kws.py.

The in-memory AST adds yield points to the original formulas. Calls and
owners come from live Python frames. No second classifier supplies the UI.
"""
import ast
import json
import sys
from pathlib import Path

import numpy as np


# The pinned source hash and regression test guard this correspondence.
ASSIGNED = {
    88: ("pre", "x"),
    89: ("power", "power"),
    90: ("mel", "pic"),
    98: ("loud", "loud"),
    101: ("source", "source", "(float(centre[0,0]), float(width[0,0]))"),
    123: ("small", "small"),
    153: ("z", "z"),
    154: ("scores", "s"),
    155: ("flat", "flat", "(float(m['swing']),)"),
    156: ("bonus", "s", "(int(flat),)"),
}
RETURNS = {
    93: ("heard", "(float(spread[0]),)"),
    102: ("aligned", "()"),
    107: ("grad", "('fine' if kit is self.fine else 'coarse' if kit is self.coarse else 'pairs',)"),
    120: ("pairs", "()"),
    124: ("desc", "()"),
    135: ("swing", "energy[0].tolist()"),
    168: ("pad", "(int(left), len(x))"),
    171: ("trim", "(int(start), len(x))"),
}
METHODS = {"logmel", "align", "describe", "histogram", "gradients", "cooccurrence", "swing"}
OBSERVED = {"asarray", "pad", "cumsum", "argmax", "argsort", "rfft", "log", "log10",
            "sqrt", "clip", "abs", "absolute", "concatenate", "swapaxes", "mean",
            "sum", "quantile", "max", "reshape", "astype", "append", "index"}


def expression(text):
    return ast.parse(text, mode="eval").body


def probe(kind, node, details="()"):
    # Yield the value and pass the exact same Python object back to its consumer.
    call = ast.Call(ast.Name("_pause", ast.Load()),
                    [ast.Constant(kind), ast.Constant(node.lineno), node, expression(details)], [])
    return ast.copy_location(ast.YieldFrom(call), node)


class Stops(ast.NodeTransformer):
    def visit_Call(self, node):
        node = self.generic_visit(node)
        if isinstance(node.func, ast.Attribute) and node.func.attr in METHODS:
            return ast.copy_location(ast.YieldFrom(node), node)
        return node

    def visit_Return(self, node):
        node = self.generic_visit(node)
        if node.lineno == 124:
            # Preserve the author's evaluation order and the 0.35 / 0.7 factors.
            elts = node.value.args[0].elts
            for i, name in enumerate(("fine", "density", "coarse")):
                elts[i] = probe(name, elts[i])
        if node.lineno in RETURNS:
            name, details = RETURNS[node.lineno]
            node.value = probe(name, node.value, details)
        return node

    def visit_Assign(self, node):
        node = self.generic_visit(node)
        if node.lineno == 154:
            node.value.left = probe("basis", node.value.left)
        if node.lineno in ASSIGNED:
            name, value, *rest = ASSIGNED[node.lineno]
            expr = ast.copy_location(expression(value), node)
            return [node, ast.copy_location(ast.Expr(probe(name, expr, *rest)), node)]
        return node

    visit_AugAssign = visit_Assign

    def visit_Expr(self, node):
        if node.lineno == 119:
            expr = ast.copy_location(expression("out[-1]"), node)
            return [node, ast.copy_location(ast.Expr(probe("pair", expr, "(f,t)")), node)]
        return node


def trail(frame):
    result = []
    while frame is not None:
        if frame.f_code in watched:
            result.append(watched[frame.f_code])
        frame = frame.f_back
    return list(reversed(result))


def start_frame(code, offset):
    paths.append(trail(sys._getframe(1)))


def called(code, offset, fn, arg):
    name = getattr(fn, "__name__", None)
    if name in OBSERVED:
        paths.append(trail(sys._getframe(1)) + [name])


def _pause(kind, line, value, details):
    meta = {"kind": kind, "source": line, "fields": details,
            "owner": trail(sys._getframe(1)), "calls": paths.copy(),
            "shape": np.shape(value)}
    paths.clear()
    # Freeze the measured value here. Later in-place edits to s cannot change it.
    yield json.dumps(meta, allow_nan=False), np.ascontiguousarray(value, dtype="<f4").tobytes()
    return value


def classify(pcm):
    # The WAV reader supplies the same integer samples as the source CLI.
    x = yield from namespace["fit_length"](pcm)
    s, _, _, _ = yield from model.explain(x)
    order = np.argsort(-s)
    yield from _pause("pick", 187, order, ())


def begin(raw):
    global run
    if run is not None:
        run.close()
    pcm = np.frombuffer(raw.to_py() if hasattr(raw, "to_py") else raw, dtype="<i2").copy()
    if not len(pcm):
        raise ValueError("Empty PCM")
    paths.clear()
    run = classify(pcm)


def resume():
    return next(run)


def weight(name, index):
    if name not in ("project", "weights"):
        raise ValueError("Unknown matrix")
    values = model.m[name]
    if not 0 <= index < len(values):
        raise ValueError("Invalid row")
    pair = []
    if name == "weights" and index > model.m["project"].shape[1]:
        k = index-1-model.m["project"].shape[1]
        pair = [int(v[k]) for v in model.pair]
    return json.dumps(pair), np.asarray(values[index], dtype="<f4").tobytes()


def setup(path):
    global namespace, model, watched, run
    path = Path(path)
    namespace = {"__name__": "kws_instrumented", "__file__": str(path), "_pause": _pause}
    tree = Stops().visit(ast.parse(path.read_text(encoding="utf-8"), filename=str(path)))
    exec(compile(ast.fix_missing_locations(tree), str(path), "exec"), namespace)
    model = namespace["KeywordSpotter"]()
    watched = {classify.__code__: "classify", namespace["fit_length"].__code__: "fit_length",
               model.explain.__code__: "KeywordSpotter.explain"}
    for name in METHODS | {"unit"}:
        watched[getattr(model.features, name).__code__] = "Features." + name
    monitor = sys.monitoring
    tool = next(i for i in range(5, -1, -1) if monitor.get_tool(i) is None)
    monitor.use_tool_id(tool, "kws trace")
    ev = monitor.events
    monitor.register_callback(tool, ev.PY_START, start_frame)
    monitor.register_callback(tool, ev.CALL, called)
    for code in watched:
        monitor.set_local_events(tool, code, ev.PY_START | ev.CALL)
    run = None
    m = model.m
    return json.dumps({"python": sys.version.split()[0], "numpy": np.__version__,
                       "labels": namespace["LABELS"], "scale": float(m["scale"]),
                       "swing": float(m["swing"]), "mean": m["mean"].tolist()})


paths = []
