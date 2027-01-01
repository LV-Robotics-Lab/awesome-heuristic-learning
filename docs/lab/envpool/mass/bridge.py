"""Bind one reviewed Walker2d actor to a live Gymnasium observation stream.

Only the JS loader writes these modules, after verifying each byte string.
Keep two independent imports. The uninstrumented definitions serve comparisons.
The stepped definitions yield after selected statements, without re-running them.
"""
import ast
import json
import math
import sys
from collections import deque
from pathlib import Path
import numpy as np

ROOT = Path("/walker")
PATHS = []
FILES = {}
SITES = {
    "inertia/policy.py": {
        14: ("begin", "self.noisy"),
        26: ("posterior", "(self.mass.mean,self.mass.sd,self.mass.n)"),
        34: ("gain", "self.scale"),
        52: ("residual", "residual[:2]"),
        62: ("trigger", "(self.noisy,self.lag,self.active)"),
        79: ("filter", "x[:2]"),
        93: ("choose", "next(k for k in ('LIGHT','NOISY','DELAY','HEAVY') if globals()[k] is cfg)"),
        97: ("adapt", "x[:2]"),
        98: ("base", "action"),
        100: ("mix", "action"),
        101: ("history", "self.command"),
    },
    "direct/policy.py": {71: ("response", "inferred-requested")},
    "inertia/posterior.py": {76: ("measure", "(self.mean,self.sd,self.n)")},
    "inertia/world.py": {},
    "review/torso.py": {33: ("gate", "(ratio,clean)"), 42: ("height", "state[0]")},
    "walker.py": {
        21: ("reach", "reach"),
        29: ("support", "load"),
        35: ("phase", "(lead[0,0],swing[0,0])"),
        51: ("hip", "drive"),
        76: ("knee", "bend"),
        99: ("ankle", "toe"),
    },
}
# Unlike the adaptive controller, the fixed-mass ablation has an empty hook.
# It still accumulates evidence. Capture the call to that hook, not a gain update.
DELEGATE = {
    "inertia/policy.py": {"_sense", "_response", "update", "compensate", "__call__"},
    "inertia/posterior.py": {"observe", "position_impulse"},
    "review/torso.py": {"controller"},
}


def path(frame):
    stack = []
    while frame is not None and frame.f_code.co_filename in FILES:
        stack.append(frame.f_code.co_qualname)
        frame = frame.f_back
    return " › ".join(reversed(stack))


def enter():
    PATHS.append(path(sys._getframe(1)))


def event(site, value):
    frame = sys._getframe(1)
    calls, PATHS[:] = PATHS[:], []
    if isinstance(value, np.ndarray):
        value = value.ravel().tolist()
    elif isinstance(value, np.generic):
        value = value.item()
    elif isinstance(value, tuple):
        value = [v.item() if isinstance(v, np.generic) else v for v in value]
    extra = None
    if site == "measure":
        extra = frame.f_locals["self"].weight.tolist()
    elif site == "gain":
        extra = bool(frame.f_locals["self"].active)
    elif site == "begin":
        m = frame.f_locals["self"].mass
        extra = [m.mean, m.sd, m.n, m.weight.tolist()]
    return json.dumps([site, value, path(frame), calls, extra], allow_nan=False)


class Stops(ast.NodeTransformer):
    def __init__(self, file):
        self.file = file
        self.stops = SITES.get(file, {})

    def visit_FunctionDef(self, node):
        self.generic_visit(node)
        idx = int(ast.get_docstring(node) is not None)
        node.body.insert(idx, ast.parse("enter()").body[0])
        return node

    def visit_Call(self, node):
        self.generic_visit(node)
        if (self.file == "inertia/policy.py" and isinstance(node.func, ast.Attribute)
                and node.func.attr == "_begin" and isinstance(node.func.value, ast.Name)):
            return ast.copy_location(ast.YieldFrom(node), node)
        if isinstance(node.func, ast.Attribute) and node.func.attr in DELEGATE.get(self.file, ()):
            return ast.copy_location(ast.YieldFrom(node), node)
        return node

    def visit(self, node):
        result = super().visit(node)
        if not isinstance(node, ast.stmt):
            return result
        if self.file == "inertia/world.py" and isinstance(node, ast.Pass):
            spec = ("fixed", "self.scale")
        else:
            spec = self.stops.get(node.lineno)
        if spec:
            key, value = spec
            stop = ast.parse("yield event(" + repr(key) + "," + value + ")").body[0]
            return [result, ast.copy_location(stop, node)]
        return result


class SingleActor:
    """The original start() allocates a copy. Each runner already owns a new actor."""


def definitions(file, env, traced, only=None):
    source = (ROOT/file).read_text()
    FILES[file] = source
    tree = ast.parse(source, filename=file)
    if only:
        tree.body = [n for n in tree.body if isinstance(n, ast.ClassDef) and n.name in only]
    else:
        tree.body = [n for n in tree.body if isinstance(n, (ast.ClassDef, ast.FunctionDef,
                                                           ast.Assign, ast.AnnAssign))]
    if file == "review/torso.py":
        tree.body = [n for n in tree.body if not isinstance(n, ast.FunctionDef)]
    if traced:
        tree = Stops(file).visit(tree)
    context = dict(np=np, cos=math.cos, sin=math.sin, sqrt=math.sqrt, deque=deque,
                   enter=enter, event=event, __name__=file, **env)
    exec(compile(ast.fix_missing_locations(tree), file, "exec"), context)
    return context


def imports(traced, methods):
    walk = definitions("walker.py", {"_Survival": object}, traced)["Walker2d"]
    actors = {"raw": walk}
    if "threshold" in methods:
        # Selective inherits the upstream constructor and reset method. The
        # Bayesian controller allocated in on_reset is not called in this mode.
        bayes = definitions("adaptive.py", {}, False, {"Adaptive"})["Adaptive"]
        base = definitions("review/walker.py", {"Walker2d": walk, "Adaptive": bayes},
                           traced, {"Policy"})["Policy"]
        actors["threshold"] = definitions("review/torso.py", {"Policy": base}, traced)["Selective"]
    if "adaptive" in methods or "fixed" in methods:
        settings = definitions("direct/settings.py", {}, False)
        symbols = dict(Walker2d=walk, StatefulHeuristic=SingleActor,
                       DELAY=settings["DELAY"], NOISY=settings["NOISY"])
        direct = definitions("direct/policy.py", symbols, traced)
        settings = definitions("inertia/settings.py", {"feedback": settings["feedback"]}, False)
        post = definitions("inertia/posterior.py",
                           {k:direct[k] for k in ("DT", "foot", "torque")}, traced)
        symbols = {k:settings[k] for k in ("DELAY","NOISY","LIGHT","HEAVY","NOISY_FILTER","LIGHT_FILTER")}
        symbols.update({k:direct[k] for k in ("Walker","DT","EXCESS")})
        symbols.update(Mass=post["Mass"], Walker2d=walk)
        adaptive = definitions("inertia/policy.py", symbols, traced)["Adaptive"]
        actors["adaptive"] = adaptive
        actors["fixed"] = definitions("inertia/world.py", {"Adaptive": adaptive}, traced,
                                      {"FixedMass"})["FixedMass"]
    return actors


def make(actors, method):
    cls = actors[method]
    if method == "threshold":
        actor = cls("threshold", 1)
        actor.on_reset()
        return actor
    if method == "raw":
        return cls()
    return cls()._act_one


def setup():
    global actors, plain
    methods = ["raw", "threshold", "adaptive", "fixed"]
    actors, plain = imports(True, methods), imports(False, methods)


def begin(method, seed, sigma):
    global actor, script, tape, mode
    mode = method
    actor = make(actors, method)
    script = None
    PATHS.clear()
    tape = np.random.default_rng([int(seed), 29]).normal(size=(1000,17))*sigma
    rng = np.random.default_rng(int(seed))
    return json.dumps(rng.uniform(-.005, .005, 18).tolist())


def advance(state, step):
    global script
    if state is not None:
        x = np.frombuffer(state.to_py(), dtype=np.float64) + tape[step]
        script = actor(x[None] if mode == "raw" else x, step)
        return json.dumps(["obs",x.tolist(),"",[],None])
    try:
        return next(script)
    except StopIteration as end:
        command = end.value.ravel().tolist()
        return event("command", command)


setup()


def paired(method, seed, sigma, world):
    """Independent bare controller for the four-way comparison. Leave the live
    frame, suspended generator, call log and both RNG streams untouched."""
    act = make(plain, method)
    rng = np.random.default_rng(int(seed))
    world.start(rng.uniform(-.005, .005, 18))
    perturb = np.random.default_rng([int(seed),29]).normal(size=(1000,17))*sigma
    snapshots = {}
    for step in range(1000):
        state = world.sense(step)
        x = np.frombuffer(state.to_py(), dtype=np.float64) + perturb[step]
        action = act(x[None] if method == "raw" else x, step)
        finished = world.apply(action)
        if method == 'adaptive' and (finished or world.sample(step)):
            estimate = act.__self__.mass
            snapshots[str(step)] = [float(estimate.mean),float(estimate.sd),int(estimate.n)]
        if finished:
            break
    return json.dumps(snapshots,allow_nan=False)
