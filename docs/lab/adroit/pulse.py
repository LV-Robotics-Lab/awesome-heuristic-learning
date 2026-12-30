"""Step the four statements of the posted f(t, x) at their AST locations."""
import ast
import json
import math
import numpy as np
from js import adroit_enter


def counted_tanh(x):
    adroit_enter("math.tanh")
    return math.tanh(x)


def prepare(text, compare=False):
    global function, reference, spans
    tree = ast.parse(text, filename="pulse.py")
    f = tree.body[-1]
    if f.name != "f" or len(f.body) != 4 or not isinstance(f.body[-1], ast.Return):
        raise ValueError("Unexpected controller layout")
    if compare:
        scope = {}
        exec(compile(tree, "pulse.py", "exec"), scope)
        reference = scope["f"]
    else:
        reference = None
    # The posted formula is ASCII. AST columns are byte offsets in its second line.
    spans = [(node.col_offset, node.end_col_offset) for node in f.body]
    body = []
    for number, stmt in enumerate(f.body[:-1], start=1):
        body.append(stmt)
        value = ast.parse(("d,g,j,b,c", "z", "p")[number-1], mode="eval").body
        ast.increment_lineno(value, stmt.lineno - 1)
        packet = ast.Tuple([ast.Constant(number), value], ctx=ast.Load())
        body.append(ast.copy_location(ast.Expr(ast.Yield(packet)), stmt))
    f.body = body + [f.body[-1]]
    scope = {}
    exec(compile(ast.fix_missing_locations(tree), "pulse.py", "exec"), scope)
    scope["tanh"] = counted_tanh
    function = scope["f"]


def restart(revision):
    global frame
    if revision != "pulse":
        raise ValueError("Unexpected policy")
    frame = None


def begin(obs, t):
    global frame, expected
    if frame is not None:
        raise RuntimeError("Still in previous command")
    vector = np.asarray(obs.to_py(), dtype=np.float64)
    if reference:
        expected = reference(t, vector.copy())
    frame = function(t, vector)


def advance():
    global frame
    try:
        number, values = next(frame)
    except StopIteration as stop:
        frame = None
        number, values = 0, stop.value
        if reference and not np.array_equal(values, expected):
            raise ValueError("Instrumented formula differs from f")
    data = np.asarray(values, dtype=np.float64).reshape(-1).tolist()
    return json.dumps((number, data, [2], spans[number-1]), allow_nan=False, separators=(",", ":"))
