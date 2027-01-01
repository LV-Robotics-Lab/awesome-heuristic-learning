"""A statement stepper for the five NumPy policies in the pinned HL879 archive.

Only the exact public archive selected in engine.js is loaded. The same bridge
also runs under CPython for an instrumented vs unmodified comparison.
"""
import ast
import base64
import hashlib
from io import BytesIO
import json
import math
import types
import warnings
from zipfile import ZipFile

import numpy as np

POLICIES = ("hl879", "hl899x", "hl885", "hl899r", "n5")
MODES = ("normal", "shifted", "stress")
FINGERPRINT = "1342d970a653f5fef3ff2bdb207e8fb234de7426f3811b49744c3834258d2276"
NAMES = dict(mean="mean", B="mean", A="angle", F="F", C="C", m="m",
             min="min", fmax="fmax", fmin="fmin", real="real", argmax="argmax", abs="abs")
scores = None
runner = None


def load(name, code, env=None):
    module = types.ModuleType(name[:-3])
    if env:
        module.__dict__.update(env)
    exec(compile(code, name, "exec"), module.__dict__)
    return module


def ident(name):
    return ast.Name(id=name, ctx=ast.Load())


def call(name, *args):
    return ast.Call(func=ident(name), args=list(args), keywords=[])


def path(name):
    # Count actual Python boundaries in encounter order. On descent keep
    # only real callers. A nested call may suspend for more than one step.
    value = " › ".join(stack + [name])
    if calls and calls[-1][0] == value:
        calls[-1][1] += 1
    else:
        calls.append([value, 1])


def nested(name, gen):
    path(name)
    stack.append(name)
    try:
        return (yield from gen)
    finally:
        stack.pop()


def invoke(name, fn, *args, **kwargs):
    global scores
    path(name)
    stack.append(name)
    try:
        out = fn(*args, **kwargs)
        if name == "argmax":
            scores = np.asarray(args[0]).ravel().tolist()
        return out
    finally:
        stack.pop()


def hook(module, key, label):
    fn = getattr(module, key)

    def trace(*args, **kwargs):
        return invoke(label, fn, *args, **kwargs)

    setattr(module, key, trace)


class Expressions(ast.NodeTransformer):
    def visit_Call(self, node):
        node = self.generic_visit(node)
        if not isinstance(node.func, ast.Name):
            return node
        name = node.func.id
        if name in ("f", "R"):
            return ast.YieldFrom(value=call("_nested", ast.Constant(value=name), node))
        if name in NAMES:
            node.args[:0] = [ast.Constant(value=NAMES[name]), node.func]
            node.func = ident("_invoke")
        return node


def target_name(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, (ast.List, ast.Tuple)):
        return ",".join(target_name(x) for x in node.elts)
    raise ValueError(ast.dump(node))


def instrument(key, src):
    """Separate semicolon statements, keeping each expression and its short circuits."""
    statements = []
    tree = ast.parse(src)
    expr = Expressions()
    lines = src.splitlines()

    def row(node, owner, kind, key="", arg=None):
        pos = len(statements) + 1
        head = lines[node.lineno - 1]
        if isinstance(node, ast.FunctionDef):
            code = head.lstrip().split(":", 1)[0] + ":"
        elif isinstance(node, (ast.If, ast.For, ast.While)):
            word = {ast.If: "if", ast.For: "for", ast.While: "while"}[type(node)]
            prefix = word + (" " + target_name(node.target) + " in" if word == "for" else "")
            code = prefix + " " + ast.get_source_segment(src, arg) + ":"
        else:
            code = ast.get_source_segment(src, node)
        statements.append(dict(line=node.lineno, code=code, path=owner, kind=kind, name=key))
        return ast.Constant(value=pos)

    def stop(pos, value=None):
        return ast.Expr(value=ast.Yield(value=call("_stop", pos, value or ast.Constant(value=None))))

    def many(nodes, owner):
        items = []
        for node in nodes:
            if isinstance(node, ast.FunctionDef):
                pos = row(node, node.name, "enter", node.name)
                node.body = [stop(pos)] + many(node.body, node.name)
                items.append(node)
            elif isinstance(node, ast.Global):
                items.append(node)
            elif isinstance(node, ast.For):
                name = target_name(node.target)
                pos = row(node, owner, "loop", name, node.iter)
                node.iter = expr.visit(node.iter)
                node.body = [stop(pos, ident(name))] + many(node.body, owner)
                node.orelse = many(node.orelse, owner)
                items.append(node)
            elif isinstance(node, (ast.While, ast.If)):
                var = "cube" if isinstance(node.test, ast.BoolOp) else "branch" if isinstance(node, ast.If) else "remain"
                pos = row(node, owner, "test", var, node.test)
                node.test = ast.YieldFrom(value=call("_decide", pos, expr.visit(node.test)))
                node.body = many(node.body, owner)
                node.orelse = many(node.orelse, owner)
                items.append(node)
            elif isinstance(node, ast.Return):
                pos = row(node, owner, "return", "R")
                node.value = ast.YieldFrom(value=call("_result", pos, expr.visit(node.value)))
                items.append(node)
            elif isinstance(node, (ast.Assign, ast.AugAssign)):
                dest = node.targets[0] if isinstance(node, ast.Assign) else node.target
                name = target_name(dest)
                kind = "read" if name == "x,z,r" else "set"
                pos = row(node, owner, kind, name)
                value = ident(name) if "," not in name else ast.Call(func=ident("len"), args=[ident("x")], keywords=[])
                items.extend((expr.visit(node), stop(pos, value)))
            elif isinstance(node, ast.Expr) and isinstance(node.value, ast.Call):
                name = node.value.func.id
                pos = row(node, owner, "move" if name == "m" else "call", name)
                # If the geometric simulator rejects the request, the failing
                # instruction is still the active one and owns its calls.
                if name == "m":
                    items.append(ast.Expr(value=call("_moving", pos)))
                items.extend((expr.visit(node), stop(pos)))
            else:
                raise TypeError(ast.dump(node))
        return items

    root = next(f for f in tree.body if isinstance(f, ast.FunctionDef) and f.name == "play")
    tree.body = [tree.body[0]] + many([root], "play")
    ast.fix_missing_locations(tree)
    env = dict(_nested=nested, _invoke=invoke, _stop=stop_at, _result=result,
               _decide=decide, _moving=moving)
    compiled = load(key + ".py", tree, env).play
    statements.append(dict(line=350, code="play(self.camera,self.move)", path="World.run", kind="start", name="play", file="scene.py"))
    statements.append(dict(line=351, code="self.score()", path="World.run", kind="judge", name="score", file="scene.py"))
    return compiled, statements


def floats(*values):
    return [float(x) for x in values]


def point(c):
    return floats(c.real, c.imag)


def pose(data):
    return [*point(data[0]), *floats(*data[1:])]


def held(v):
    if not v:
        return None
    if len(v) == 1:
        return [v[0]]
    return [v[0], *point(v[1]), float(v[2]), *v[3:]]


def capture():
    w = world
    state = dict(arms=list(map(pose, w.pose)), hold=list(map(held, w.hold)),
                 metrics=w.metrics.copy(), actions=w.actions.copy(), events=w.events.copy())
    if "cube" in w.parts:
        state["cube"] = pose((w.cube, w.side, w.base, w.q))
    if "marker" in w.parts:
        state["cup"] = pose((w.cup, w.inner, w.rim))
        state["marker"] = pose((w.pen, w.pen_a))
        if w.done_pen:
            state["tip"] = point(w.pen_tip)
    if "airpod" in w.parts:
        state.update(case=pose((w.case, w.case_a, w.scale)), lid=w.lid, socket=point(w.socket),
                     bud=pose((w.bud, w.bud_a)), seated=w.done_bud)
    if w.blocks:
        state.update(blocks=list(map(pose, w.blocks)), target=pose((w.target, w.row)), scale=float(w.block_scale))
    return state


def reading():
    global sensor
    xyz, z, red = world.camera()
    if sampler is not None:
        path("uniform")
        z = z + extra * sampler.uniform(-1, 1, len(z))
    if not audit:
        # The visual buffer is an independent copy before z -= min(z).
        packed = np.column_stack((xyz.real, xyz.imag, z, red)).astype("<f4")
        sensor = base64.b64encode(packed.tobytes()).decode("ascii")
    return xyz, z, red


def brief(value):
    if value is None:
        return ""
    if callable(value):
        return value.__name__
    if isinstance(value, (list, tuple, np.ndarray)) and np.ndim(value):
        return " × ".join(map(str, np.shape(value)))
    if isinstance(value, (complex, np.complexfloating)):
        return f"{value.real:.2f} {value.imag:+.2f}i"
    if isinstance(value, (float, np.floating)):
        return f"{float(value):.5g}"
    return str(value)


def moving(pos):
    global active
    active = pos


def stop_at(pos, value=None, status=None):
    global sensor, scores, active, previous, frame
    if audit and status is None:
        calls.clear()
        scores = None
        return None
    row = lines[pos - 1]
    s = dict(pos=pos, owner=" › ".join(stack), calls=calls.copy(), output=brief(value))
    calls.clear()
    if status is not None:
        s.update(last=True, status=status, metrics=world.metrics.copy())
        raw = json.dumps(world.log, separators=(",", ":"), sort_keys=True).encode()
        s.update(digest=hashlib.sha256(raw).hexdigest())
        if audit:
            s.update(log=world.log, events=world.events)
    kind = row["kind"]
    if not audit:
        if kind == "start" or kind == "move" or status is not None:
            frame = capture()
            s["state"] = frame
            s["changes"] = world.events[previous:]
            previous = len(world.events)
            if kind == "move" and world.log:
                s["target"] = world.log[-1]
        if sensor is not None:
            s["cloud"] = sensor
            sensor = None
        if scores is not None:
            s.update(scores=scores, chosen=int(np.argmax(scores)))
            scores = None
        if kind == "set" and row["name"] == "k":
            cats, counts = np.unique(value.astype(int), return_counts=True)
            s["levels"] = list(zip(cats.tolist(), counts.tolist()))
        if kind == "set" and row["name"] == "w" and isinstance(value, np.ndarray):
            s["selection"] = np.flatnonzero(value).tolist()
        if kind == "set" and row["name"] in ("g", "c") and np.isscalar(value):
            s["point"] = point(value)
    active = None
    return s


def decide(pos, value):
    test = bool(value)
    yield stop_at(pos, test)
    return test


def result(pos, value):
    yield stop_at(pos, value)
    return value


def init(raw):
    global scene, compiled, policies, texts, fixtures
    if hashlib.sha256(raw).hexdigest() != FINGERPRINT:
        raise ValueError("HL879.zip checksum")
    fixtures = {}
    with ZipFile(BytesIO(raw)) as archive:
        names = [key + ".py" for key in POLICIES] + ["scene.py", "readable.py", "hlnoise.py", "evaluate.py", "paired.py"]
        texts = {p: archive.read("HL879/" + p).decode() for p in names}
        for name in POLICIES:
            fixtures[name] = {}
            for file in ("evaluate", "hlnoise"):
                doc = json.loads(archive.read("HL879/" + name + "_" + file + ".json"))
                fixtures[name][file] = dict(seed=doc["seed"], n=doc["n"], passed=doc["passed"],
                                            total=doc["total"], losses=[
                    [r["task"], r.get("mode", "noise"), r.get("extra_uniform_z_mm"), int(idx), reason]
                    for r in doc["results"] for idx, reason in r["errors"].items()])
        pair = json.loads(archive.read("HL879/paired.json"))
        for p in pair["policies"]:
            fixtures[p["name"]]["paired"] = dict(seed=pair["seed"], n=pair["n"],
                               losses=[[r["task"], "paired", .4, int(idx), reason]
                                       for r in p["results"] for idx, reason in r["errors"].items()])
    scene = load("scene.py", texts["scene.py"])
    for fn in ("camera", "move", "push", "cube_motion", "release", "score"):
        hook(scene.World, fn, "World." + fn)
    for fn in ("require", "grid", "glyph", "err"):
        hook(scene, fn, fn)
    compiled = {p: instrument(p, texts[p + ".py"]) for p in POLICIES}
    policies = {p: load(p + ".py", texts[p + ".py"]).play for p in POLICIES}
    return json.dumps(dict(texts=texts, fixtures=fixtures, paths=scene.PATHS,
                           programs={k: v[1] for k, v in compiled.items()}))


def execute(cfg, mode="trace"):
    global calls, world, stack, lines, active, scores, sampler, extra, sensor, previous, frame, audit
    name, task, layout, i = (cfg[k] for k in ("policy", "task", "layout", "trial"))
    t = scene.TASKS.index(task)
    report = "paired" if layout == "paired" else "hlnoise" if layout == "noise" else "evaluate"
    # A fixed common seed set lets a visitor switch versions on the same layout.
    base = cfg.get("roster", name)
    fixture = fixtures[base][report]
    if not (type(i) is int and 0 <= i < fixture["n"]):
        raise ValueError("trial")
    master = fixture["seed"]
    m = MODES.index(layout) if report == "evaluate" else 2
    extra = .4 if layout == "paired" else cfg.get("extra", 0)
    if extra not in (0, .05, .1, .2, .4):
        raise ValueError("extra height noise")
    sampler = None if report == "evaluate" else np.random.default_rng([master, 3, t, i])
    calls, stack, active, scores, sensor, previous = [], ["World.run"], None, None, None, 0
    audit = mode != "trace"
    play, lines = compiled[name]
    world = scene.World(task, m, [master, m, t, i])
    frame = None
    if mode == "plain":
        def original(camera, move):
            policies[name](reading, move)

        with warnings.catch_warnings():
            if report != "evaluate":
                warnings.simplefilter("error", RuntimeWarning)
            status = world.run(original)
        yield stop_at(len(lines), status, status)
        return
    yield stop_at(len(lines) - 1, task)
    try:
        with warnings.catch_warnings():
            if report != "evaluate":
                warnings.simplefilter("error", RuntimeWarning)
            yield from nested("play", play(reading, world.move))
            world.score()
        status = "pass"
    except scene.Miss as err:
        status = str(err)
    except (RuntimeWarning, FloatingPointError, ValueError, IndexError, ZeroDivisionError) as err:
        if not world.log:
            raise
        status = type(err).__name__ + ": " + str(err)[:100]
    yield stop_at(active or len(lines), status, status)


def begin(payload):
    global runner
    if runner is not None:
        runner.close()
    runner = execute(json.loads(payload))


def tick():
    return json.dumps(next(runner), allow_nan=False, separators=(",", ":"))


def check(payload):
    cfg = json.loads(payload)
    mode = cfg.get("test", "audit")
    last = list(execute(cfg, mode))[-1]
    return json.dumps(last, allow_nan=False, separators=(",", ":"))
