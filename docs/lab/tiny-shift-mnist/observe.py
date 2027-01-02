"""Observe expression results in the four pinned classifiers, without re-running the math."""
import ast
import json
from pathlib import Path

import numpy as np

SIZES = (358, 339, 299, 260)


def shift(x, dy, dx):
    y = np.zeros_like(x)
    y[max(dy, 0):28+min(dy, 0), max(dx, 0):28+min(dx, 0)] = x[
        max(-dy, 0):28-max(dy, 0), max(-dx, 0):28-max(dx, 0)]
    return y


class Tap(ast.NodeTransformer):
    """Each wrapped expression returns the very same object to its caller."""
    def visit(self, node):
        stop = None
        if isinstance(node, ast.Call):
            name = ast.unparse(node.func)
            if name == "d":
                stop = 8 if isinstance(node.args[0], ast.Call) else 7
            elif name == "f" and node.lineno == 5:
                stop = "fft"
            elif name == "argmax":
                stop = 14
            else:
                stop = {"sign": 3, "pad": 2}.get(name)
        elif isinstance(node, ast.Subscript):
            if isinstance(node.value, ast.Call):
                if node.lineno == 7:
                    stop = 10
            elif ast.unparse(node.value) == "mgrid":
                stop = 4
        elif isinstance(node, ast.List) and isinstance(node.elts[0], ast.Starred):
            stop = 5
        elif isinstance(node, ast.BinOp):
            if isinstance(node.op, ast.Pow) and isinstance(node.left, ast.List):
                stop = 6
            if isinstance(node.op, ast.Mult):
                stop = 9
            if isinstance(node.op, ast.Div) and isinstance(node.left, ast.BinOp):
                stop = 11
            if isinstance(node.op, ast.MatMult):
                stop = 13
                node.right = self.wrap(12, node.right)
        result = self.generic_visit(node)
        return self.wrap(stop, result) if stop is not None else result

    @staticmethod
    def wrap(stage, expr):
        return ast.copy_location(ast.Call(ast.Name("_tap", ast.Load()),
                              [ast.Constant(stage), expr], []), expr)


class Powers:
    def __getitem__(self, key):
        # Original NumPy on 64-bit systems makes signed 64-bit exponents.
        return np.c_[key].astype(np.int64)


class Frame(dict):
    def __getitem__(self, key):
        return Powers() if key == "c_" else super().__getitem__(key)


def compile_one(n):
    file = f"phase{n}.py"
    tree = ast.parse(Path(file).read_bytes(), filename=file)
    return compile(ast.fix_missing_locations(Tap().visit(tree)), file, "exec")


programs = {size: compile_one(size) for size in SIZES}


class MissingPhase(Exception):
    pass


def ink(a):
    data = np.asarray(a, dtype=float)
    return np.rint(120 * data / (np.max(np.abs(data)) or 1)).astype("i1").ravel().tolist()


def sample(n, x, dy, dx, keep=True):
    y = shift(x, dy, dx)
    stages = []
    pending = []
    def stop(k, **d):
        names = {1: "shift", 2: "numpy.pad", 3: "numpy.sign", 4: "mgrid.__getitem__",
                 5: "list unpack", 6: "power", 7: "numpy.gradient", 8: "numpy.gradient",
                 9: "multiply", 10: "numpy.fft.fftn", 11: "divide", 12: "flat" if n == 260 else "ravel + view",
                 13: "matmul", 14: "numpy.argmax"}
        stages.append([k, d, pending + [names[k]]])
        pending.clear()

    def tap(k, v):
        if k == 3 and not np.all(np.isfinite(v) & (abs(v) > .99)):
            stop(k, missing=True)
            raise MissingPhase
        if not keep:
            return v
        if k == "fft":
            pending.append("numpy.fft.fftn")
            return v
        if k == 2:
            stop(k, pixels=v.ravel().tolist())
        if k == 3:
            stop(k, angles=np.angle(v).tolist())
        if k == 4:
            stop(k, count=int(v[0].size))
        if k == 5:
            stop(k, first=v[0], length=len(v))
        if k == 6:
            stop(k, weights=ink(v))
        if k in (7, 8, 9):
            a = np.asarray(v)
            stop(k, images=[ink(img) for img in a.reshape(-1, 32, 32)])
        if k in (10, 11):
            # First two retained Fourier planes, with the phase of every bin.
            z = v.reshape(-1, 5, v.shape[-1])
            stop(k, planes=len(z), angles=np.angle(z[:2]).ravel().tolist(),
                 magnitude=ink(np.abs(z[:2])))
        if k == 12:
            stop(k, features=ink(np.asarray(v)))
        if k == 13:
            stop(k, scores=v.tolist())
        if k == 14:
            stop(k, label=int(v))
        return v
    if keep:
        stop(1, pixels=y.ravel().tolist(), lost=int(np.count_nonzero(x)-np.count_nonzero(y)))
    ns = Frame(X=y, _tap=tap)
    try:
        exec(programs[n], ns)
    except MissingPhase:
        return stages if keep else -1
    return stages if keep else int(ns['p'])


def trace(n, pixels, offsets):
    x = np.asarray(json.loads(pixels), dtype=np.uint8).reshape(28, 28)
    results = [sample(n, x, dy, dx) for dx, dy in json.loads(offsets)]
    return json.dumps(results, allow_nan=False, separators=(',', ':'))
