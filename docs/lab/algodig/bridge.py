"""Compile pinned AlgoDig routines with resumable stops in the browser.

Only the inference functions are loaded. The original commands for training
and opening datasets are never executed from the gallery. For CPython tests
`compile_program(..., False)` returns the same functions without any probes.
"""
import ast
import json
import sys
import types
from pathlib import Path

import numpy as np
import scipy

# File, selected functions, and observed assignments or return expressions.
# We keep source line numbers distinct for the shared live-code viewer.
PARTS = {
    "features.py": ({"melbank", "describe"}, {
        23: ("normal", "x"), 26: ("valid", "valid"), 27: ("crop", "b"),
        30: ("power", "p"), 32: ("logmel", "spec"), 33: ("dct", "c"),
        34: ("energy", "c"), 38: ("cepstra", None),
    }),
    "front.py": ({"reduced"}, {6: ("center", "x"), 9: ("smooth", "x")}),
    "recipe.py": ({"patches"}, {15: ("deltas", None)}),
    "temporal_pool.py": ({"contributions", "pool"}, {
        22: ("z", "z"), 25: ("posterior", "post"), 28: ("contributions", None),
        10: ("block", None), 12: ("whole", "whole"), 13: ("locals", "local"),
        14: ("regional", "regional"),
    }),
    "infer.py": ({"load_weights", "infer"}, {
        42: ("gain", "x"), 44: ("resample", "y"), 45: ("kept", "cep"),
        47: ("standard", "f"), 50: ("reverse", "H"),
        52: ("a", "a"), 53: ("b", "b"), 54: ("pick", None),
    }),
}
SUSPEND = {"describe", "patches", "reduced", "contributions", "pool", "block"}
MONITORED = SUSPEND | {"infer"}
paths = []
current = None


def stack(frame):
    parts = []
    while frame:
        if frame.f_code in watched:
            parts.append(frame.f_code.co_name)
        frame = frame.f_back
    return list(reversed(parts))


def entered(code, offset):
    paths.append(stack(sys._getframe(1)))


def called(code, offset, fn, arg):
    name = getattr(fn, "__name__", None)
    if name and name not in SUSPEND and name not in {"_stop", "append"}:
        paths.append(stack(sys._getframe(1)) + [name])


def _stop(kind, pos, value):
    # Freeze a copy before in-place operations can change a prior review step.
    frame = sys._getframe(1)
    row = dict(kind=kind, pos=pos, calls=paths.copy(), owner=stack(frame),
               file=frame.f_code.co_filename)
    paths.clear()
    if kind == "block":
        row["start"] = frame.f_back.f_locals.get("i", -1)
    if kind == "valid":
        row["frames"] = len(frame.f_locals["e"])
    if kind == "crop":
        data = [frame.f_locals["a"], value]
    elif kind == "pick":
        data = value[2:]
    else:
        data = value
    a = np.ascontiguousarray(data, dtype="<f8")
    row["shape"] = a.shape
    yield json.dumps(row), a.tobytes()
    return value


class Stops(ast.NodeTransformer):
    def __init__(self, sites):
        self.sites = sites
        self.seen = set()

    def probe(self, node, value):
        kind = self.sites[node.lineno][0]
        self.seen.add(node.lineno)
        call = ast.Call(ast.Name("_stop", ast.Load()),
                        [ast.Constant(kind), ast.Constant(node.lineno), value], [])
        return ast.copy_location(ast.YieldFrom(call), node)

    def visit_Call(self, node):
        node = self.generic_visit(node)
        if isinstance(node.func, ast.Name) and node.func.id in SUSPEND:
            return ast.copy_location(ast.YieldFrom(node), node)
        return node

    def visit_Return(self, node):
        node = self.generic_visit(node)
        if node.lineno in self.sites:
            assert self.sites[node.lineno][1] is None
            node.value = self.probe(node, node.value)
        return node

    def visit_Assign(self, node):
        site = self.sites.get(node.lineno)
        if not site or ast.unparse(node.targets[0]) != site[1] and site[0] != "energy":
            return self.generic_visit(node)
        name = site[1]
        if site[0] == "locals":
            # yield from is invalid in a comprehension. Walk exactly the same
            # iterator, call expression and slices, appending in the same order.
            comp = node.value
            assert isinstance(comp, ast.ListComp) and len(comp.generators) == 1
            gen = comp.generators[0]
            assert not gen.ifs and not gen.is_async
            elt = self.visit(comp.elt)
            node.value = ast.List([], ast.Load())
            append = ast.Expr(ast.Call(ast.Attribute(ast.Name(name, ast.Load()), "append", ast.Load()), [elt], []))
            loop = ast.copy_location(ast.For(gen.target, gen.iter, [append], []), node)
            body = [node, loop]
        else:
            body = [self.generic_visit(node)]
        return body + [ast.copy_location(ast.Expr(self.probe(node, ast.Name(name, ast.Load()))), node)]

    def visit_AugAssign(self, node):
        node = self.generic_visit(node)
        if node.lineno not in self.sites:
            return node
        name = self.sites[node.lineno][1]
        assert name == ast.unparse(node.target)
        return [node, ast.copy_location(ast.Expr(self.probe(node, ast.Name(name, ast.Load()))), node)]


def compile_program(root, trace=False):
    namespace = {"__name__": "algodig_word", "_stop": _stop}
    for filename, (functions, sites) in PARTS.items():
        path = root / ("upstream/" + filename + ".txt" if filename != "infer.py" else filename)
        tree = ast.parse(path.read_text(encoding="utf-8"), filename)
        tree.body = [part for part in tree.body if
                     isinstance(part, ast.FunctionDef) and part.name in functions or
                     filename in {"features.py", "infer.py"} and isinstance(part, (ast.Import, ast.ImportFrom, ast.Assign))]
        if trace:
            probe = Stops(sites)
            tree = probe.visit(tree)
            assert probe.seen == set(sites), (filename, set(sites) - probe.seen)
        exec(compile(ast.fix_missing_locations(tree), filename, "exec"), namespace)
    return namespace


def load(root, trace=True):
    global program, params, watched
    root = Path(root)
    program = compile_program(root, trace)
    params = program["load_weights"](root / "fisher.npz")
    if not trace:
        return
    watched = {program[k].__code__ for k in MONITORED if k != "block"}
    watched.update(c for c in program["pool"].__code__.co_consts
                   if isinstance(c, types.CodeType) and c.co_name == "block")
    assert len(watched) == len(MONITORED)
    monitor = sys.monitoring
    tool = next(i for i in range(5, -1, -1) if monitor.get_tool(i) is None)
    monitor.use_tool_id(tool, "algodig")
    ev = monitor.events
    monitor.register_callback(tool, ev.PY_START, entered)
    monitor.register_callback(tool, ev.CALL, called)
    for code in watched:
        monitor.set_local_events(tool, code, ev.PY_START | ev.CALL)
    return json.dumps({"python": sys.version.split()[0], "numpy": np.__version__,
                       "scipy": scipy.__version__, "shapes": {k: a.shape for k, a in params.items()}})


def begin(raw, rate, reverse):
    global current
    if current is not None:
        current.close()
    x = np.frombuffer(raw.to_py() if hasattr(raw, "to_py") else raw, dtype="<f8").copy()
    paths.clear()
    current = program["infer"](x, rate, params, reverse)


def advance():
    return next(current)
