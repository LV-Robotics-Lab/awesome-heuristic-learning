"""Suspend the running upstream Python at decisions. No prediction tapes."""
import ast
import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace

import numpy as np

# Ordered dictionary keys are the line numbers in unmodified source files.
# A yield follows the real assignment. Before a return we evaluate its value
# once, suspend and return that same value to the waiting parent.
watch = {
    "bench": {15, 22, 29, 32, 44, 49},
    "plan": {16, 20},
    "whole_body": {25, 42, 47, 70, 81, 85, 118, 124, 142, 155, 161, 202, 203, 228, 229, 230},
    "feedback": {23, 25, 31},
}
edges = {
    "bench": {"plan", "controller", "env.step", "env.reset"},
    "plan": {"_body", "choose", "expand"},
    "whole_body": {"choose", "expand", "adjust", "self.feedback", "self.observe"},
}
short = {"bench":"B", "whole_body":"W", "plan":"P", "feedback":"F"}
gates = []
spans = {}


def branch(key, value):
    gates.append([key, bool(value)])
    return value


class Suspend(ast.NodeTransformer):
    def __init__(self, file):
        self.key = file

    def visit_Call(self, n):
        name = ast.unparse(n.func)
        self.generic_visit(n)
        if name in edges.get(self.key, ()):
            return ast.copy_location(ast.YieldFrom(n), n)
        return n

    def visit_If(self, n):
        self.generic_visit(n)
        if (self.key, n.lineno) in {("bench",18), ("whole_body",71),
                                   ("whole_body",119), ("whole_body",154),
                                   ("whole_body",162), ("feedback",21), ("plan",57)}:
            n.test = ast.Call(ast.Name("__branch__", ast.Load()), [
                ast.Constant(short[self.key]+str(n.lineno)), n.test], [])
        return n

    def stop(self, n):
        if n.lineno in watch[self.key]:
            code = short[self.key]+str(n.lineno)
            spans[code] = [n.lineno, n.end_lineno]
            return [ast.copy_location(ast.Expr(ast.Yield(ast.Constant(code))), n)]
        return []

    def visit_Assign(self, n):
        if (self.key, n.lineno) in {("whole_body",157), ("plan",19)}:
            # Python forbids yield from inside comprehensions. Expand only the
            # two calls over the pulse list. Preserve order and assignment.
            root = n.value
            seq = root if isinstance(root, ast.ListComp) else root.args[0]
            assert len(seq.generators) == 1 and not seq.generators[0].ifs
            start = ast.parse("__pulses = []").body[0]
            g = seq.generators[0]
            append = ast.Expr(ast.Call(ast.Attribute(ast.Name("__pulses",ast.Load()),
                "append",ast.Load()), [self.visit(seq.elt)], []))
            loop = ast.For(g.target, g.iter, [append], [])
            if root is seq:
                n.value = ast.Name("__pulses",ast.Load())
            else:
                root.args[0] = ast.Name("__pulses",ast.Load())
            return [ast.copy_location(x, n) for x in (start,loop,n)]
        self.generic_visit(n)
        return [n] + self.stop(n)

    visit_AugAssign = visit_Assign

    def visit_Return(self, n):
        self.generic_visit(n)
        markers = self.stop(n)
        if not markers:
            return n
        temp = ast.copy_location(ast.Assign([ast.Name("__value", ast.Store())], n.value), n)
        n.value = ast.Name("__value", ast.Load())
        return [temp, *markers, n]

    def visit_Expr(self, n):
        if self.key == "whole_body" and n.lineno in (229,230):
            # Execute these native bindings in the matching MuJoCo WASM heap
            # before exposing the corresponding stop to Runner.
            return self.stop(n)
        self.generic_visit(n)
        return [n] + self.stop(n)


class Base:
    """Bind just the fields read by StandingArm to live double precision data."""
    def reset(self, *, seed=None):
        self.np_random = np.random.default_rng(seed)

    def __init__(self):
        self.unwrapped = self
        self.tip = self.head = 0  # compact views of the two required sites
        self.data = SimpleNamespace(act=activation, ctrl=ctrl, site_xpos=point.reshape(1,3),
            qpos=root, xpos=head.reshape(1,3), warning=SimpleNamespace(number=fault))
        self.action_space = SimpleNamespace(shape=(354,),
            contains=lambda x: x.shape == (354,) and x.dtype == np.float32 and
            np.all((-1 <= x) & (x <= 1)))
        self.source = SimpleNamespace(reset=self.reset_source)

    def reset_source(self, *, seed):
        # load.reset already performed exactly this deterministic reset.
        assert seed == 0


def sigmoid_muscle_activation(action, xp):
    return 1.0 / (1.0 + xp.exp(-5.0 * (action - 0.5)))


def load_package(prefix, traced):
    pack = sys.modules[prefix] = ModuleType(prefix)
    pack.__path__ = []
    for name in ["tasks", "feedback", "whole_body", "plan", "__init__", "bench"]:
        path = Path("/policy") / (name+".py")
        key = prefix+"."+name
        mod = pack if name == "__init__" else ModuleType(key)
        sys.modules[key] = mod
        mod.__dict__.update(__package__=prefix, __file__=str(path), __branch__=branch,
                            Base=Base, sigmoid_muscle_activation=sigmoid_muscle_activation)
        tree = ast.parse(path.read_text())
        if name == "bench":  # CLI-only multiprocessing is not available on WASM
            tree.body = [x for x in tree.body if x.lineno != 5]
        if traced and name in watch:
            if name == "whole_body":
                fn = next(x for x in tree.body if isinstance(x,ast.FunctionDef) and x.name=="make_env")
                cls = next(x for x in fn.body if isinstance(x, ast.ClassDef))
                cls.bases = [ast.Name("Base",ast.Load())]
                cls.body = [x for x in cls.body if x.name in {"reset","step","observe"}]
                fn.body = [cls, fn.body[-1]]
            tree = Suspend(name).visit(tree)
            ast.fix_missing_locations(tree)
        exec(compile(tree, str(path), "exec"), mod.__dict__)
        if name == "bench":
            pack.trial = mod.trial
    return pack

point, root, head = (np.zeros(3) for _ in range(3))
fault = np.zeros(1, "i")
activation, ctrl = np.zeros((2,354))
provisional, debt, expected = np.zeros((3,354))
action = np.zeros(354, "f")
obs = np.zeros(360,"f")
goal = np.zeros(3)


def prepare(verify):
    global live, plain
    live = load_package("live", True)
    plain = load_package("direct", False) if verify else None
    keys = "point root head fault activation ctrl provisional debt expected action obs goal".split()
    return json.dumps(dict(addresses={k: globals()[k].ctypes.data for k in keys},
                           spans=spans, numpy=np.__version__))


def restart(task, seed, policy):
    global trial, env, pending, mode, name, reference, commands, idx, pulse_index
    mode, name = policy, task
    env = live.make_env(name)
    for a in (provisional, debt, expected, action):
        a.fill(0)
    gates.clear()
    idx = pulse_index = 0
    reference = commands = None
    trial = live.trial(env, name, int(seed), mode)
    while next(trial) != "B15":
        pass
    goal[:] = env.target
    obs[:] = trial.gi_frame.f_locals["obs"]
    pending = True


def same_input():
    global reference, commands, idx
    if mode == "open":
        if commands is None:
            commands = plain.plan(name, obs)
        u = commands[idx]
    else:
        if reference is None:
            reference = plain.make_policy(name)
        u = reference(obs)
    idx += 1
    return u


def advance():
    global pending, pulse_index
    if pending:
        pending = False
        key = "B15"
    else:
        try:
            key = next(trial)
        except StopIteration:
            return ""
    stack = []
    f = trial
    while f is not None:
        loc = f.gi_frame.f_locals
        fn = f.gi_code.co_qualname.split("<locals>.")[-1]
        stack.append(fn)
        f = f.gi_yieldfrom
    value = None
    if key == "B29":
        action[:] = loc["action"]
        provisional[:] = action
        if plain is not None:
            direct = same_input()
            if not np.array_equal(action, direct):
                raise ValueError(("trace changed action",idx,float(np.max(np.abs(action-direct)))))
    elif key == "B32":
        obs[:] = loc["obs"]
        value = [bool(loc["done"]), bool(loc["limit"])]
    elif key == "B44":
        value = [bool(loc["hits"][-1]), float(loc["errors"][-1][0]),
                 bool(loc["fault"]), bool(loc["done"] or loc["limit"] or loc["fault"])]
    elif key == "B49":
        value = loc["__value"]
    elif key == "W42":
        value = [len(loc["order"]), loc["seed"].tolist(), (1000*loc["peak"][loc["seed"]]).tolist()]
    elif key == "W47":
        value = len(loc["ids"])
    elif key == "W70":
        value = [loc["k"]+1, loc["ids"][loc["j"]].tolist(), loc["ratios"][loc["r"]].tolist(),
                 (loc["scores"]*1000).tolist()]
    elif key == "W81":
        value = [loc["best"], float(loc["scores"][loc["best"]]*1000)]
    elif key == "W85":
        value = loc["nominal"].tolist()
    elif key == "W25":
        provisional[:] = loc["__value"]
        pulse_index += 1
        value = pulse_index
    elif key == "W161":
        provisional[:] = loc["a"]
        value = loc["i"]
    elif key == "W118":
        value = [loc["j"],(loc["drift"]*1000).tolist()]
    elif key == "W124":
        value = [float(loc[k]) for k in "xyz"]
    elif key == "W142":
        provisional[:] = loc["__value"]
    elif key == "F23":
        debt[:] = loc["self"].debt
    elif key == "F25":
        provisional[:] = loc["u"]
    elif key == "F31":
        expected[:] = loc["self"].expected
        value = loc["_"]+1
    elif key == "W202":
        value = bool(loc["self"].upright)
    elif key == "W203":
        value = [loc["error"],bool(loc["info"]["solved"])]
    elif key in ("W155","P16"):
        value = loc["goal"].tolist()
    out = json.dumps([key,stack,gates,value])
    gates.clear()
    return out
