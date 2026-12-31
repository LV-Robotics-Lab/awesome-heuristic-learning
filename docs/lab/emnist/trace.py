"""Observe Qsing0's ten-line expression without substituting predictions.

Each selected expression is evaluated once. It yields its actual result and
returns that exact object on resume. A lambda delegates to its real generator
frame. Computation stops inside m and b even when one calls the other.
"""
import ast
import hashlib
import json
import sys

import numpy as np

POST_HASH = "feb0b4281ce5c1924a951df2ebecc9df2c9cab894470a0e1a7dba2833e1a5898"
DATA_HASH = "1820212812faa05308d30bb6ceb4729e652d4ef31fa57f0c386bcf1f78131af9"


class Exponents64:
    """In this dedicated interpreter, reproduce NumPy's 64-bit integer power table.

    Pyodide's default integer is int32. Only c_[12:20], the exponent vector,
    needs widening. All other indexing expressions retain their own dtype.
    """
    def __init__(self, native):
        self.native = native

    def __getitem__(self, key):
        arr = self.native[key]
        if key == slice(12, 20):
            return arr.astype(np.int64, copy=False)
        return arr


original_columns = np.c_
if original_columns[12:20].dtype.itemsize == 4:
    np.c_ = Exponents64(original_columns)


def prepare(text, posted):
    parsed = ast.parse(text)
    library, *lines = parsed.body
    assert isinstance(library, ast.ImportFrom) and library.module == "numpy"
    marks = {}
    # Select by expression identity before adding probes. The readable
    # listing splits the original's last statement at its expression tree.
    if posted:
        i, m, k, t, b, grad, z, label = (line.value for line in lines)
        winner = label.left.left.left.left
        mat = winner.args[0]
        weights, features = mat.left, mat.right.value
        powers = weights.func.value.value
        pooled = features.left
        points = [i, m.body, k.left, k.right, k, t, b.body, grad, z,
                  powers.left, powers, weights, *pooled.args[1:], pooled,
                  features, mat, winner, label]
        names = {m.lineno: "m", b.lineno: "b"}
        assert len(points) == 20 and winner.func.id == "argmax"
    else:
        points = [line.value.body if isinstance(line.value, ast.Lambda) else line.value
                  for line in lines]
        names = {3: "m", 8: "b"}
    for pos, expr in enumerate(points, 2):
        marks[id(expr)] = pos

    class Probe(ast.NodeTransformer):
        def visit(self, node):
            p = marks.get(id(node))
            out = super().visit(node)
            if p is not None:
                call = ast.Call(ast.Name("_point", ast.Load()), [ast.Constant(p), out], [])
                return ast.copy_location(ast.YieldFrom(call), node)
            return out

        def visit_Call(self, node):
            node = self.generic_visit(node)
            name = node.func.id if isinstance(node.func, ast.Name) else getattr(node.func, "attr", "")
            if name in ("m", "b"):
                return ast.YieldFrom(node)
            if name in ("gradient", "sum", "exp", "clip", "einsum", "reshape", "argmax"):
                return ast.Call(ast.Name("_applied", ast.Load()),
                                [ast.Constant(name), node.func, *node.args], node.keywords)
            return node

    body = ast.parse("def classify(X, key): pass").body[0]
    body.body = [Probe().visit(line) for line in lines]
    module = ast.fix_missing_locations(ast.Module([library, body], []))
    return compile(module, "posted.py" if posted else "expanded.py", "exec"), names


class Recorder:
    def __init__(self, program, key):
        code, self.names = program
        ns = dict(_point=self.point, _applied=self.applied)
        exec(code, ns)
        self.fn, self.key = ns["classify"], key
        self.trail = []

    def path(self, frame):
        stack = []
        while frame and frame.f_code is not self.fn.__code__:
            if frame.f_code.co_name == "<lambda>":
                stack.append(self.names[frame.f_code.co_firstlineno])
            frame = frame.f_back
        if frame is None:
            raise RuntimeError("Trace outside classifier")
        return " › ".join(["classify", *reversed(stack)])

    def record(self, path):
        if self.trail and self.trail[-1]["path"] == path:
            self.trail[-1]["n"] += 1
        else:
            self.trail.append(dict(path=path, n=1))

    def applied(self, name, fn, *args, **kwargs):
        out = fn(*args, **kwargs)
        self.record(self.path(sys._getframe(1)) + " › " + name)
        return out

    def point(self, pos, result):
        frame = sys._getframe(1)
        owner = self.path(frame)
        if pos == 2:
            self.record(owner)
        if pos in (3, 8):
            self.record(owner)
        calls, self.trail = self.trail, []
        yield pos, result, owner, calls, frame.f_lineno
        return result

    def run(self, image):
        if image.shape != (28, 28) or image.dtype != np.float64 or not image.any():
            raise ValueError("Expected a nonempty 28 × 28 grayscale array")
        self.trail.clear()
        return self.fn(image, self.key)


def install(post, expanded, data):
    if hashlib.sha256(data.encode()).hexdigest() != DATA_HASH:
        raise ValueError("Invalid code points")
    key = "".join(map(chr, json.loads(data)))
    if post:
        if hashlib.sha256(post.encode()).hexdigest() != POST_HASH:
            raise ValueError("Source digest mismatch")
        literal, = [n.value for n in ast.walk(ast.parse(post))
                    if isinstance(n, ast.Constant) and isinstance(n.value, str)
                    and len(n.value) == 328]
        if literal != key:
            raise ValueError("Unexpected 328-character string")
    return Recorder(prepare(post or expanded, bool(post)), key)


def encoded(a):
    a = np.asarray(a)
    if not np.all(np.isfinite(a)):
        raise ArithmeticError("Nonfinite activation")
    return a.ravel().tolist()


def display(classifier, image):
    state = {}
    visits = {}
    for pos, v, owner, calls, raw in classifier.run(image):
        visits[pos] = visits.get(pos, 0) + 1
        if pos == 2:
            state["axis"] = encoded(v)
        if pos in (3, 4, 5, 6):
            state[{3: "mean", 4: "xy", 5: "yy", 6: "slant"}[pos]] = float(v)
        if pos == 7:
            state["axis4"] = encoded(v)
        if pos == 8:
            state["row" if visits[pos] == 1 else "col"] = encoded(v)
        if pos == 9:
            state.update(gy=encoded(v[0]), gx=encoded(v[1]))
        if pos == 10:
            state.update(yr=encoded(v.real), xi=encoded(v.imag))
        if pos == 11:
            state["codes"] = v
        if pos == 12:
            # Integer arithmetic must stay in signed int64. In particular,
            # JavaScript Number cannot exactly represent the large weights.
            assert v.shape == (8, 328) and v.dtype == np.int64
            state["powers"] = True
        if pos == 13:
            assert v.shape == (41, 64)
            state["weights"] = True
        if pos == 14:
            state["directions"] = encoded(v)
        if pos == 17:
            state["grid"] = encoded(v)
        if pos == 18:
            state["features"] = encoded(v)
        if pos == 19:
            state["scores"] = encoded(v)
        if pos in (20, 21):
            state["winner" if pos == 20 else "answer"] = int(v)
        yield json.dumps(dict(pos=pos, raw=raw, owner=owner, calls=calls, visit=visits[pos],
                              last=pos == 21, **state), allow_nan=False, separators=(",", ":"))
        state.clear()


def browser_input(data):
    pixels = np.frombuffer(data.to_py(), dtype=np.uint8).reshape(28, 28).astype(np.float64)
    return display(current, pixels)
