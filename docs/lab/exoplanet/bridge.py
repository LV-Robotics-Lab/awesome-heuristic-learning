"""One suspended NumPy calculation, verified at the decision against the original."""
import ast
import json
import sys
import types
from pathlib import Path

import numpy as np


paths = []
# Multiple models have identical lambda bytecode. Code objects compare by
# value but monitoring registers each by identity, so keep every instance.
watch = {}
current = None


def stack(f):
    names = []
    while f and id(f.f_code) in watch:
        names.append(watch[id(f.f_code)][1])
        f = f.f_back
    return names[::-1]


def called(code, offset, fn, arg):
    name = getattr(fn, "__name__", "")
    if name and fn is not _stop:
        paths.append(stack(sys._getframe(1)) + [watch.get(id(getattr(fn, "__code__", None)), (None, name))[1]])


def _stop(pos, value, operand=None):
    owner = stack(sys._getframe(1))
    calls = paths.copy()
    paths.clear()
    return pos, value, operand, owner, calls


def generator(code, model):
    """Yield immediately after each source row, never re-evaluating an operand."""
    name = Path(model["file"]).name
    tree = ast.parse(code, name)
    steps = {s["pos"]:s for s in model["steps"]}
    namespace = {"_stop":_stop}
    assert isinstance(tree.body[0], ast.ImportFrom)
    exec(compile(ast.Module(body=tree.body[:1], type_ignores=[]), name, "exec"), namespace)
    definition = ast.parse("def evaluate(G, L, O, E): pass")
    body = definition.body[0].body = []
    for i, stmt in enumerate(tree.body[1:], 1):
        body.append(stmt)
        if i+1 < len(tree.body) and tree.body[i+1].lineno == stmt.lineno:
            continue
        site = steps[stmt.lineno]
        kind = site["kind"]
        key = site["name"]
        if kind == "setup":
            key = "e"
        elif kind == "ratio":
            key = "()"
        value = ast.parse(key, mode="eval").body
        args = [ast.Constant(stmt.lineno), value]
        if kind in ("term", "factor"):
            if site["i"] == 0:
                args.append(ast.Name(id=key, ctx=ast.Load()))
            else:
                # Keep the exact original operand, including NaN or +/-inf.
                # Subtracting two rounded partial results would lose precision.
                stmt.value.right = ast.NamedExpr(ast.Name("_rhs", ast.Store()), stmt.value.right)
                args.append(ast.Name("_rhs", ast.Load()))
        if kind == "pick":
            args.append(ast.Name(site["score"], ast.Load()))
        pause = ast.Expr(ast.Yield(ast.Call(ast.Name("_stop", ast.Load()), args, [])))
        body.append(ast.copy_location(pause, stmt))
    exec(compile(ast.fix_missing_locations(definition), name, "exec"), namespace)
    evaluate = namespace["evaluate"]
    watch[id(evaluate.__code__)] = (evaluate.__code__, name)
    for c in evaluate.__code__.co_consts:
        if isinstance(c, types.CodeType) and c.co_name == "<lambda>":
            watch[id(c)] = (c, "k" if model["size"] == 141 else "S")
    return evaluate


def load(root):
    global programs, source, steps
    root = Path(root)
    models = json.loads((root / "programs.json").read_bytes())
    programs, source, steps = {}, {}, {}
    for m in models:
        size = m["size"]
        name = Path(m["file"]).name
        src = (root / "upstream" / (name + ".txt")).read_bytes()
        assert len(src) == size
        source[size] = (compile(src, name, "exec"),
                        compile(src.rsplit(b">", 1)[0], name, "exec"))
        programs[size] = generator((root / "expanded" / f"{size}.py.txt").read_bytes(), m)
        steps[size] = {s["pos"]:s for s in m["steps"]}
    np.seterr(all="ignore")
    mon = sys.monitoring
    tool = next(i for i in range(5, -1, -1) if mon.get_tool(i) is None)
    mon.use_tool_id(tool, "transit")
    mon.register_callback(tool, mon.events.CALL, called)
    for code, _ in watch.values():
        mon.set_local_events(tool, code, mon.events.CALL)
    return json.dumps(dict(python=sys.version.split()[0], numpy=np.__version__))


def inputs(row):
    assert row.dtype == "<f4" and row.shape == (684,)
    return row[:201], row[201:282], row[282:483], row[483:]


def original(size, curves):
    # Same per-star namespaces as final_test.py and final_test_sub1k.py.
    out = []
    for code in source[size]:
        scope = dict(zip("GLOE", curves, strict=True))
        exec(code, scope, scope)
        out.append(scope["p"])
    return out


def verify(result, score, size, curves):
    expected, raw = original(size, curves)
    if (expected != result or np.asarray(score).dtype != np.asarray(raw).dtype
            or not (score == raw or (np.isnan(raw) and np.isnan(score)))):
        raise ArithmeticError(f"{size} B disagrees with original")
    return expected, raw


def rank(size, raw):
    if size != 141:
        assert np.isfinite(raw)
        return float(raw)
    return float(np.nan_to_num(float(raw), nan=0., posinf=1e12, neginf=0.))


def array(raw):
    # A read-only buffer prevents cross-candidate mutation.
    return np.frombuffer(bytes(raw.to_py() if hasattr(raw, "to_py") else raw), dtype="<f4")


def begin(size, raw):
    global current, active, curves
    if current is not None:
        current.close()
    paths.clear()
    active = size
    curves = inputs(array(raw))
    current = programs[active](*curves)


def advance():
    pos, v, operand, owner, calls = next(current)
    site = steps[active][pos]
    rec = dict(pos=pos, owner=owner, calls=calls, dtype=str(np.asarray(v).dtype))
    if site["kind"] == "pick":
        pred, raw = verify(v, operand, active, curves)
        rec.update(pred=bool(pred), rank=rank(active, raw), checked=True)
    a = np.ascontiguousarray(v, dtype="<f8")
    payload = a.tobytes()
    if operand is not None:
        payload += np.asarray(operand, dtype="<f8").tobytes()
    return json.dumps(rec, allow_nan=False), payload


def compare(raw):
    """Direct execution of the four unexpanded source files, outside the trace."""
    outputs = []
    for size in programs:
        result, score = original(size, inputs(array(raw)))
        row = list(steps[size].values())[-1]
        outputs.append(dict(size=size, pred=bool(result), threshold=row["threshold"],
                            score=float(score) if np.isfinite(score) else str(score),
                            rank=rank(size, score)))
    return json.dumps(outputs, allow_nan=False)
