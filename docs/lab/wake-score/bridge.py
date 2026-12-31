"""Trace the small NumPy procedure with the browser's CPython interpreter."""
import ast
import json
import sys

import numpy as np


class WideIndex:
    # Desktop NumPy uses 64-bit indices on this benchmark. Wasm32 uses int32,
    # which would reinterpret the 20 ninth powers as just 80 signed bytes.
    def __getitem__(self, key):
        return np.r_[key].astype(np.int64)


def compile_checked(post, expanded):
    # Check the displayed operation graph against the posted expression.
    # Substituting local names back into each return must give identical ASTs
    # after removing the one explicit int64 portability cast.
    def expression(source):
        assigned = {}

        class Inline(ast.NodeTransformer):
            def visit_Name(self, n):
                return assigned.get(n.id, n)

            def visit_Call(self, n):
                n = self.generic_visit(n)
                if isinstance(n.func, ast.Attribute) and n.func.attr == "astype":
                    assert len(n.args) == 1 and n.args[0].id == "int64"
                    return n.func.value
                return n

        for step in ast.parse(source).body[-1].body:
            node = Inline().visit(step.value)
            if isinstance(step, ast.Return):
                return ast.dump(node)
            assigned[step.targets[0].id] = node

    if expression(post) != expression(expanded):
        raise ValueError("Unexpected expression graph")
    if sys.byteorder != "little":
        raise ValueError("This scorer packs 64-bit words in little-endian order")
    env, plain = {}, {}
    exec(compile(post, "f.py.txt", "exec"), env)
    if np.r_[*b"ab"].itemsize != 8:
        env["r_"] = WideIndex()
    exec(compile(expanded, "expanded.py", "exec"), plain)
    return env["f"], plain["f"]


def report(kind, line, value):
    a = np.asarray(value)
    meta = {"kind": kind, "pos": line, "shape": a.shape, "calls": list(paths), "complex": np.iscomplexobj(a)}
    paths.clear()
    if kind == "packed":
        meta["hex"] = [f"{int(v) & ((1 << 64)-1):016x}" for v in value]
        a = a.view("u1")
    elif np.iscomplexobj(a):
        a = a.real
    return json.dumps(meta), np.ascontiguousarray(a, dtype="<f8").tobytes()


class Stops(ast.NodeTransformer):
    @staticmethod
    def stop(key, node, value):
        probe = ast.Call(ast.Name("_report", ast.Load()), [ast.Constant(key), ast.Constant(node.lineno), value], [])
        return ast.copy_location(ast.Expr(ast.Yield(probe)), node)

    def visit_Assign(self, node):
        name = node.targets[0].id
        return [node, self.stop(name, node, ast.Name(name, ast.Load()))]

    def visit_Return(self, node):
        return self.stop("score", node, node.value)


def started(code, offset):
    paths.append(code.co_name)


def called(code, offset, fn, arg):
    if fn is report:
        return
    name = getattr(fn, "__name__", None)
    if name is not None:
        paths.append(code.co_name + " › " + name)


def setup(post, expanded):
    global reference, normal, traced, paths, run
    reference, normal = compile_checked(post, expanded)
    paths = []
    tree = ast.fix_missing_locations(Stops().visit(ast.parse(expanded)))
    env = {"_report": report}
    exec(compile(tree, "expanded.py", "exec"), env)
    traced = env["f"]
    monitor = sys.monitoring
    slot = next(i for i in range(5, -1, -1) if monitor.get_tool(i) is None)
    monitor.use_tool_id(slot, "Marvin")
    ev = monitor.events
    monitor.register_callback(slot, ev.PY_START, started)
    monitor.register_callback(slot, ev.CALL, called)
    monitor.set_local_events(slot, traced.__code__, ev.PY_START | ev.CALL)
    run = None
    return json.dumps({"python": sys.version.split()[0], "numpy": np.__version__, "intp": np.dtype(np.intp).itemsize})


def read_pcm(data):
    buf = data.to_py() if hasattr(data, "to_py") else data
    return np.frombuffer(buf, dtype="<i2").copy()


def begin(data, unit):
    global run
    if run is not None:
        run.close()
    x = read_pcm(data)
    if x.size != 16000:
        raise ValueError("Expected exactly 16,000 PCM samples")
    paths.clear()
    run = traced(x / 32768 if unit else x)


def resume():
    return next(run)


def compare(data):
    rows = []
    for x in read_pcm(data).reshape(-1, 16000):
        result = []
        for values in (x, x / 32768):
            a = float(reference(values))
            b = float(normal(values))
            if a != b:
                raise ArithmeticError("Expanded and original scores differ")
            result.append(a)
        rows.append(result)
    return json.dumps(rows, allow_nan=False)
