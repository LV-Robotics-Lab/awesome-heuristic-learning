"""Run a verified Policy Golf controller on the gallery's portable Chipmunk world.

Only the evaluator is split at decision and physics boundaries. The imported
play function, including any generator expression, retains its Python bytecode.
"""
import ast
import json
import math
import sys
from pathlib import Path
from types import CodeType

import numpy as np

BASE = Path("/golf")
size = int((BASE/"size").read_text())
vision, hold = size == 360, size == 283
policy_name = {360:"pusht-pixels.py", 257:"pusht.py", 283:"pusht_hold.py"}[size]
eval_name = "hold.py" if hold else "common.py"
program = (BASE / policy_name).read_bytes()
assert len(program) == size
namespace = {}
exec(compile(program, policy_name, "exec"), namespace)
play = namespace["play"]


def pair(z):
    return [float(z.real), float(z.imag)]


class Environment:
    """gym-pusht 0.1.8 state or pixels_agent_pos, with Gymnasium's TimeLimit."""
    def __init__(self, world):
        self.world = world

    def make(self, name, obs_type):
        if name != "gym_pusht/PushT-v0" or obs_type != ("pixels_agent_pos" if vision else "state"):
            raise ValueError("Unexpected task")
        return self

    def reset(self, seed):
        rng = np.random.Generator(np.random.PCG64(np.random.SeedSequence(seed)))
        self.world.reset(int(rng.integers(50, 450)), int(rng.integers(50, 450)),
                         int(rng.integers(100, 400)), int(rng.integers(100, 400)),
                         float(rng.uniform(-np.pi, np.pi)))
        self.count = 0
        self.first = 0
        return self.observe(), {"is_success":False}

    def observe(self):
        a = np.frombuffer(self.world.state().to_py(), dtype=np.float64)
        if vision:
            image = np.frombuffer(self.world.sensor().to_py(), dtype=np.uint8).reshape(96, 96, 3)
            self.numbers = a[:2].tolist()
            return dict(pixels=image.copy(), agent_pos=a[:2].copy())
        o = np.array([a[0], a[1], a[4], a[5], float(a[6]) % (2*np.pi)], dtype=np.float64)
        self.numbers = o.tolist()
        return o

    def step(self, action):
        if action.shape != (2,) or action.dtype != np.float32 or not (0 <= action[0] <= 512 and 0 <= action[1] <= 512):
            raise ValueError("Expected one clipped float32 XY")
        coverage = self.world.step(float(action[0]), float(action[1]))
        self.count += 1
        success = coverage > .95
        if success and not self.first:
            self.first = self.count
        return (self.observe(), min(1., max(0., coverage / .95)), success, self.count >= 300,
                {"is_success":success, "coverage":coverage})

    def close(self):
        pass


def make_episode(env):
    tree = ast.parse((BASE/eval_name).read_bytes(), eval_name)
    func, = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "episode"]
    if not hold:
        # Keep only the selected task. The two environment imports are supplied
        # by this adapter. All PushT decisions, clipping and stop logic remain.
        func.body = [s for s in func.body if s.lineno <= 55 and not isinstance(s, ast.Import)]
        func.body[-1].body = [s for s in func.body[-1].body if not isinstance(s, ast.Import)]
    def marker(kind, at):
        return ast.copy_location(ast.Expr(ast.Yield(ast.Constant(kind))), at)
    class Pause(ast.NodeTransformer):
        def visit_Assign(self, node):
            if not isinstance(node.value, ast.Call) or not isinstance(node.value.func, ast.Attribute):
                return node
            if node.value.func.attr == "reset":
                return [node, marker("reset",node)]
            if node.value.func.attr != "step":
                return node
            command = node.value.args[0]
            separate = ast.copy_location(ast.Assign([ast.Name("action", ast.Store())], command),node)
            node.value.args[0] = ast.copy_location(ast.Name("action", ast.Load()), command)
            return [separate, marker("action",node), node, marker("step",node)]
    Pause().visit(func)
    scope = dict(np=np, gym=env, load=lambda _:play)
    code = compile(ast.fix_missing_locations(ast.Module([func], [])), eval_name, "exec")
    exec(code, scope)
    if hold:
        return lambda seed:scope["episode"](seed,env,play)
    return lambda seed:scope["episode"](("pusht-pixels" if vision else "pusht",policy_name,seed))


# Each position is a span in the original short source. A single line can
# contain all six generator visits. The source is plain ASCII at this pin.
def positions():
    fn = ast.parse(program).body[-1]
    ret = fn.body[-1]
    def loc(n):
        assert n.lineno == n.end_lineno
        return n.lineno, [n.col_offset, n.end_col_offset]
    spans = {"read":(fn.lineno, [0, fn.body[0].col_offset - 1]), "choose":loc(ret.value)}
    if vision:
        calls = [n for n in ast.walk(fn) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)]
        for key, func in (("mask","argwhere"),("angle","angle"),("rank","argmax")):
            spans[key] = loc(next(c for c in calls if c.func.id == func))
        for key, name in (("center","c"), ("moment","u"), ("need","N")):
            spans[key] = loc(next(n for n in fn.body if isinstance(n,ast.Assign)
                and isinstance(n.targets[0],ast.Name) and n.targets[0].id == name))
        spans["axis"] = loc(next(n for n in fn.body if isinstance(n,ast.AugAssign)))
        spans["choose"] = loc(ret.value)
    else:
        spans["pose"] = loc(fn.body[2])
        gen = next(n for n in ast.walk(fn) if isinstance(n, ast.GeneratorExp))
        spans["candidate"] = loc(gen.elt)
        spans["choose"] = loc(ret.value)
        if hold:
            spans["idle"] = loc(ret.value.value.args[0])
    return spans

SPANS = positions()


class Visits:
    """CPython monitoring observes real arguments, live frames, returns and yields."""
    def __init__(self):
        self.pending = []
        self.probing = False
        self.candidates = []
        m = sys.monitoring
        slot, e = m.PROFILER_ID, m.events
        m.use_tool_id(slot, "Policy Golf calls")
        for key, handler in ((e.PY_START,self.start), (e.PY_RETURN,self.returned),
                             (e.PY_YIELD,self.yielded), (e.CALL,self.calls)):
            m.register_callback(slot, key, handler)
        m.set_local_events(slot, play.__code__, e.PY_START | e.PY_RETURN | (e.CALL if vision else 0))
        for fn in (Environment.reset, Environment.step, np.clip.__wrapped__):
            m.set_local_events(slot,fn.__code__,e.PY_RETURN)
        if vision:
            for fn in (np.argwhere, np.angle, np.argmax):
                m.set_local_events(slot,fn.__wrapped__.__code__,e.PY_RETURN)
        else:
            gen, = [x for x in play.__code__.co_consts if isinstance(x,CodeType) and x.co_name == "<genexpr>"]
            m.set_local_events(slot,gen,e.PY_START | e.PY_YIELD)

    def emit(self, frame, key, data):
        path = []
        while frame:
            path.append(frame.f_code.co_name if frame.f_code.co_name == "<genexpr>" else frame.f_code.co_qualname)
            if frame.f_code.co_name=="episode":
                break
            frame = frame.f_back
        if frame is None:
            raise RuntimeError("Missing episode call")
        if key in SPANS:
            filename = policy_name
            line, span = SPANS[key]
        else:
            filename = eval_name
            line, span = frame.f_lineno, None
            if key == "clip":
                row = EVAL_LINES[line-1]
                span = [row.index("np.clip("), row.rindex(")")]
        self.pending.append(dict(key=key, file=filename, line=line, span=span, path=path[::-1], data=data))

    def start(self, code, offset):
        if self.probing: return
        f = sys._getframe(1)
        if code is play.__code__:
            self.candidates.clear()
            self.selected = None
            self.gates = None
            o = f.f_locals["o" if vision else "e"]
            self.emit(f,"read",[(o["agent_pos"] if vision else o).tolist()])
        else:
            v = f.f_back.f_locals
            self.emit(f.f_back, "pose", [pair(v["b"]), pair(v["r"])])
            if hold:
                self.emit(f.f_back,"idle",[-1.,[float(v["x"]),float(v["y"])]])

    def calls(self, code, offset, func, first):
        if self.probing: return
        f = sys._getframe(1)
        if func is np.angle:
            v = f.f_locals
            self.emit(f, "axis", [pair(v["u"]), pair(v["V"])])
            self.emit(f, "need", [v["N"].tolist(), [pair(x) for x in v["p"]]])
        elif func is abs or func is np.abs:
            v = f.f_locals
            if first is v.get("d"):
                self.emit(f, "center", [pair(v["c"])])
            elif first is v.get("u"):
                self.emit(f, "moment", [pair(v["v"]),pair(v["u"])])
            elif "D" in v:
                # Distances are display diagnostics from the evaluated operand
                # of abs(V-p+12*n). They are never sent to the policy.
                self.gates = np.abs(first).tolist()

    def yielded(self, code, offset, result):
        if self.probing: return
        f = sys._getframe(1)
        v = f.f_locals
        self.candidates.append(result)
        self.emit(f,"candidate",[len(self.candidates)-1,pair(v["p"]),float(result[0]),float(v["c"]),
                    [float(result[1]),float(result[2])],bool(v["T"] if hold else v["c"] < .07)])

    def returned(self, code, offset, result):
        if self.probing: return
        f = sys._getframe(1)
        k = code.co_name
        if k == "reset":
            self.emit(f,"reset",[int(f.f_locals["seed"])])
        elif k == "step":
            self.emit(f,"step",[f.f_locals["action"].tolist(),float(result[4]["coverage"]),bool(result[2])])
        elif k == "clip":
            if f.f_back.f_code.co_name=="episode":
                self.emit(f,"clip",[result.tolist()])
        elif k == "argwhere":
            self.emit(f,"mask",[(result[:,0]*96+result[:,1]).tolist()])
        elif k == "angle":
            self.emit(f,"angle",[result.tolist()])
        elif k == "argmax":
            self.selected = int(result)
            self.emit(f,"rank",[f.f_locals["a"].tolist(),self.selected,self.gates])
        elif k == "play":
            if not vision:
                # Slicing the winning tuple preserves object identity, even for
                # equal-valued mirror candidates. No second evaluation of min.
                self.selected = next((i for i,(_,x,y) in enumerate(self.candidates)
                                      if x is result[0] and y is result[1]),-1)
                if self.selected == -1 and not (hold and f.f_locals["x"] is result[0] and f.f_locals["y"] is result[1]):
                    raise ValueError("Missing generator selection")
            if self.selected is None:
                raise ValueError("Missing selection")
            self.emit(f,"choose",[self.selected,[float(x) for x in result]])
        else:
            raise RuntimeError(k)

    def drain(self):
        out, self.pending = self.pending, []
        return out


EVAL_LINES = (BASE/eval_name).read_text().splitlines()

class Session:
    def __init__(self, world):
        self.env = Environment(world)
        self.episode = make_episode(self.env)
        self.job = None
        self.events = Visits()

    def reset(self, seed):
        if self.job is not None:
            self.job.close()
        self.events.drain()
        self.seed = int(seed)
        self.job = self.episode(self.seed)
        return self.advance()

    def advance(self):
        kind = next(self.job)
        data = self.job.gi_frame.f_locals
        e = dict(kind=kind, issued=self.env.count, events=self.events.drain())
        if kind == "action":
            e["target"] = data["action"].tolist()
            if not np.all(np.isfinite(data["action"])):
                # One visible pixel can make the controller's moment undefined.
                # Keep the actual play and clip returns, reject the command
                # before the physics call and never substitute an action.
                def fields(x):
                    if isinstance(x, list):
                        return [fields(v) for v in x]
                    if isinstance(x, float) and not math.isfinite(x):
                        return "NaN" if math.isnan(x) else ("+Inf" if x>0 else "-Inf")
                    return x
                e["kind"] = "invalid"
                e["target"] = fields(e["target"])
                e["end"] = dict(seed=self.seed, success=False, steps=self.env.count,
                                invalid=True, attempted=self.env.count+1)
                for op in e["events"]:
                    clean = fields(op["data"])
                    if clean != op["data"]:
                        op.update(data=clean, invalid=True)
                self.job.close()
                self.job = None
        else:
            e["obs"] = self.env.numbers
        if kind == "step":
            e.update(coverage=float(data["info"]["coverage"]),reward=float(data["r"]),
                     terminated=bool(data["term"]),truncated=bool(data["trunc"]),
                     first=self.env.first)
            if e["truncated"] or (not hold and e["terminated"]):
                try:
                    next(self.job)
                except StopIteration as done:
                    e["end"] = done.value
                    self.job = None
                else:
                    raise RuntimeError("Expected evaluator completion")
        return json.dumps(e, allow_nan=False, separators=(",",":"))


json.dumps({"python": sys.version.split()[0], "numpy": np.__version__, "bytes":size})
