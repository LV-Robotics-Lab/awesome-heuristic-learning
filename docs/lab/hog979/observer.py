"""Observe the pinned MNIST HOG function without replacing any of its operations."""

import ast
import hashlib
import json
import sys

import numpy as np
import scipy

SHA = "e0af3ac5771b98185bedc0fee6ad09cd9164db913cdfefb34757d9d934d90312"
FILE = "mnist980_hog.py"

# Exact expression boundaries in CPython's AST, not character offsets in the file.
# Line 10 includes Latin-1 data. CPython columns count bytes AFTER UTF-8 conversion.
SPANS = {
    (5, 3, 15): "axis", (6, 7, 19): "xy", (6, 23, 33): "yy", (6, 3, 34): "slope",
    (7, 14, 53): "warp", (7, 5, 54): "grad", (8, 3, 39): "window",
    (9, 15, 34): "compass", (9, 5, 50): "project", (9, 5, 58): "clip",
    (9, 5, 61): "cube", (9, 3, 61): "vertical", (9, 3, 65): "hist",
    (10, 20, 876): "packed", (10, 878, 887): "radix", (10, 20, 889): "trits",
    (10, 19, 905): "weights", (10, 914, 922): "total", (10, 906, 929): "features",
    (10, 19, 934): "scores", (10, 12, 935): "winner",
}


def check(condition, detail):
    if not condition:
        raise ValueError(detail)


class Stops(ast.NodeTransformer):
    def __init__(self):
        self.names = []

    def visit(self, node):
        value = super().visit(node)
        if not isinstance(node, ast.expr):
            return value
        name = SPANS.get((node.lineno, node.col_offset, node.end_col_offset))
        if name is None:
            return value
        self.names.append(name)
        # Evaluation pauses immediately AFTER the expression. send() supplies
        # exactly the object it yielded, including strides, views and scalars.
        pair = ast.Tuple(elts=[ast.Constant(value=name), value], ctx=ast.Load())
        return ast.copy_location(ast.Yield(value=pair), node)


def info(raw):
    lines = raw.decode("latin-1").split("\n")
    check(len(lines) == 10, "line count")
    spans = {"input": [4, 0, len(lines[3])]}
    for (row, start, stop), name in SPANS.items():
        data = lines[row - 1].encode()
        spans[name] = [row, len(data[:start].decode()), len(data[:stop].decode())]
    spans["return"] = [10, 1, len(lines[9])]
    return {"spans": spans, "python": sys.version.split()[0],
            "numpy": np.__version__, "scipy": scipy.__version__}


class Classifier:
    def __init__(self, raw):
        check(len(raw) == 979 and hashlib.sha256(raw).hexdigest() == SHA, "unverified program")
        original, marked = {}, {}
        exec(compile(raw, FILE, "exec"), original)
        self.original = original["f"]
        tree = ast.parse(raw, FILE)
        stops = Stops()
        stops.visit(tree)
        check(stops.names == list(SPANS.values()), "incompatible parser")
        definition = next(n for n in tree.body if isinstance(n, ast.FunctionDef))
        entry = ast.Expr(value=ast.Yield(value=ast.Tuple(
            elts=[ast.Constant(value="input"), ast.Name(id="X", ctx=ast.Load())], ctx=ast.Load())))
        definition.body.insert(0, ast.copy_location(entry, definition))
        exec(compile(ast.fix_missing_locations(tree), FILE, "exec"), marked)
        self.stepper = marked["f"]
        self.info = info(raw)
        # Only the stepped f code object is monitored. Calls in the observer,
        # the vanilla f and the library internals are not counted.
        self.calls = []
        mon = sys.monitoring
        tool = next(k for k in range(5, -1, -1) if mon.get_tool(k) is None)
        mon.use_tool_id(tool, "hog979")
        events = mon.events.CALL
        mon.register_callback(tool, events, self._call)
        if hasattr(mon.events, "CALL_KW"):
            mon.register_callback(tool, mon.events.CALL_KW, self._call)
            events |= mon.events.CALL_KW
        mon.set_local_events(tool, self.stepper.__code__, events)

    def _call(self, code, offset, fn, *args):
        if code is not self.stepper.__code__:
            return
        name = getattr(fn, "__qualname__", getattr(fn, "__name__", type(fn).__name__))
        self.calls.append(name)

    def steps(self, image):
        check(image.shape == (28, 28) and image.dtype == np.uint8, "expected 28 × 28 bytes")
        runner = self.stepper(image)
        current = None
        self.calls.clear()
        # Stop first at actual generator entry. No input-dependent arithmetic
        # has run. Subsequent stops carry only the calls since the last stop.
        name, entry = next(runner)
        check(name == "input" and entry is image, "input changed")
        yield name, entry, ()
        for key in SPANS.values():
            name, current = runner.send(current)
            check(name == key, "unexpected expression")
            calls = tuple(self.calls)
            self.calls.clear()
            yield name, current, calls
        try:
            runner.send(current)
        except StopIteration as result:
            check(type(result.value) is int and 0 <= result.value <= 9, "bad label")
            yield "return", result.value, tuple(self.calls)
        else:
            raise ValueError("missing return")


def load(raw):
    global model
    model = Classifier(raw)
    return json.dumps(model.info)


def start(raw):
    global steps
    steps = model.steps(np.frombuffer(raw, dtype=np.uint8).reshape(28, 28).copy())


def step():
    name, obj, calls = next(steps)
    value = np.asarray(obj)
    if np.iscomplexobj(value):
        value = np.stack([value.real, value.imag], axis=-1)
    binary = np.asarray(value, dtype="<f8").tobytes()
    with open("/step.bin", "wb") as out:
        out.write(binary)
    return json.dumps([name, list(value.shape), calls])
