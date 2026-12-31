"""Suspend the released Python on its real calls; forward native bindings to JS.

All Python files are kept unmodified. Only the selected mode and sigma run,
just as a single row of track.task. CPU and browser both integrate each trial.
"""
import ast
import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace
import numpy as np

watch = {
    "track": {20,31,33,40,41,50,72,77,82},
    "motor": {26,51,56,66,67,72,87,91,92,99,112,115,119},
    "arm": {29,35,38,39,40},
}
edges = {
    "track": {"Arm","run_gym","practice","feedforward","env.step","commands","control","summary"},
    "motor": {"smooth","features","arm.reset","arm.step","control","commands","summary"},
    "arm": {"self.step"},
}
tags = {"track":"T","motor":"M","arm":"A"}
gates = []
spans = {"T42a":[42,42],"T42b":[42,42],"T42c":[42,42]}


def branch(key, value):
    gates.append([key,bool(value)])
    return value


class Suspend(ast.NodeTransformer):
    def __init__(self,name):
        self.name = name

    def visit_FunctionDef(self,n):
        if self.name=="arm" and n.name=="__init__":
            n.name = "_initialize"  # suspend the 150 actual Arm.step calls
        return self.generic_visit(n)

    def visit_For(self,n):
        if self.name=="track" and n.lineno==78:
            # The original batch evaluates clean and then noisy. Only execute
            # the selected sigma. Each run_gym starts from a fresh reset.
            n.iter = ast.List([ast.Name("noise",ast.Load())],ast.Load())
        return self.generic_visit(n)

    def visit_Call(self,n):
        fn = ast.unparse(n.func)
        self.generic_visit(n)
        if fn in edges[self.name]:
            if fn=="Arm":
                n.func = ast.Name("__make_arm__",ast.Load())
            return ast.copy_location(ast.YieldFrom(n), n)
        return n

    def visit_If(self,n):
        self.generic_visit(n)
        if n.lineno in {"track":{35,37,39,43,73},"arm":{41},"motor":{85,113}}[self.name]:
            n.test = ast.Call(ast.Name("__branch__",ast.Load()),
                [ast.Constant(tags[self.name]+str(n.lineno)),n.test],[])
        return n

    def stop(self,n):
        if n.lineno not in watch[self.name]:
            return []
        key = tags[self.name]+str(n.lineno)
        spans[key] = [n.lineno, n.end_lineno]
        return [ast.copy_location(ast.Expr(ast.Yield(ast.Constant(key))),n)]

    def visit_Assign(self,n):
        self.generic_visit(n)
        return [n]+self.stop(n)

    def visit_Expr(self,n):
        if self.name=="arm" and n.lineno in (29,35,39,40):
            return self.stop(n)  # dispatched to the live WASM simulation
        self.generic_visit(n)
        return [n]+self.stop(n)

    def visit_Return(self,n):
        self.generic_visit(n)
        markers = self.stop(n)
        if not markers:
            return n
        tmp = ast.copy_location(ast.Assign([ast.Name("_return_value",ast.Store())],n.value),n)
        n.value = ast.Name("_return_value",ast.Load())
        return [tmp,*markers,n]


def drive(action,xp):
    return 1.0 / (1.0 + xp.exp(-5.0 * (action - 0.5)))


point, goal = np.zeros((2,3))
qpos, qvel = np.zeros((2,18))
activation, ctrl = np.zeros((2,50))
action, provisional = np.zeros((2,50),"f")
fault = np.zeros(1,"i")


class GymArm:
    """Views of required Gym fields. This is the sole physics call boundary."""
    def __init__(self):
        self.unwrapped = self
        self.data = SimpleNamespace(qpos=qpos,act=activation,ctrl=ctrl,
            site_xpos=point.reshape(1,3),warning=SimpleNamespace(number=fault))
        self.model = SimpleNamespace(nu=50,opt=SimpleNamespace(timestep=.002),site_pos=goal.reshape(1,3))
        self.tip_sids = self.target_sids = [0]

    def reset(self,seed=0):
        assert seed==0
        self.i = 0
        goal[:] = live.arm.CENTER

    def step(self,u):
        self.i += 1
        action[:] = u
        ctrl[:] = drive(u,np)
        yield "T42a"
        yield "T42b"
        yield "T42c"
        delta = goal-point
        obs = np.concatenate((qpos,qvel*.02,point,delta,activation)).astype("f")
        return obs,None,self.i>2 and np.linalg.norm(delta)>1,self.i>=2000,None


def factory():
    # Python forbids generator constructors. Explicitly enter __init__.
    instance = live.arm.Arm()
    yield from instance._initialize()
    return instance


def package(key,traced):
    root = sys.modules[key] = ModuleType(key)
    root.__path__ = []
    pack = sys.modules[key+".tracking"] = ModuleType(key+".tracking")
    pack.__path__ = []
    for name in ["arm_fixed","arm","paths","motor","track"]:
        parent = root if name=="arm_fixed" else pack
        path = Path("/policy")/(name+".py")
        ident = parent.__name__+"."+name
        mod = sys.modules[ident] = ModuleType(ident)
        setattr(parent,name,mod)
        mod.__dict__.update(__package__=parent.__name__,__file__=str(path),__branch__=branch,
            __make_arm__=factory,drive=drive,gym=SimpleNamespace(make=lambda tag:GymArm()),
            mj=SimpleNamespace(MjData=lambda m:None))
        tree = ast.parse(path.read_text())
        # Optional packages and the unused ArmReach class are not needed here.
        skip = {"arm_fixed":{5},"arm":{3,4,5,7},"track":{5,8}}.get(name,())
        tree.body = [x for x in tree.body if x.lineno not in skip]
        if traced and name in watch:
            tree = Suspend(name).visit(tree)
            ast.fix_missing_locations(tree)
        exec(compile(tree,str(path),"exec"),mod.__dict__)
    return pack


def prepare(check):
    global live,plain,refs
    live = package("instrumented",True)
    plain = package("ordinary",False) if check else None
    refs = dict(live.paths.samples(963421,32))
    refs.update({(k,-1):r for k,r in live.paths.demos().items()})
    keys = "point goal qpos qvel activation ctrl action provisional fault".split()
    return json.dumps(dict(numpy=np.__version__,spans=spans,
        addresses={k:globals()[k].ctypes.data for k in keys}))


def restart(path,idx,mode,noise):
    global ref,trial,j,policy,sigma
    j = ("line","circle","eight").index(path) if idx==-1 else idx
    ref = refs[path,idx]
    policy,sigma = mode,noise
    gates.clear()
    if plain:
        global witnessed, trials
        witnessed = []
        trials = []
    live.track.env = GymArm()
    live.track.arm = None
    for v in (action,provisional):
        v.fill(0)
    goal[:] = ref[0]
    trial = live.track.task(((path,j),ref,[mode],None,noise))
    return ref.reshape(-1)


class SuppliedInputs(GymArm):
    """For external tests only. Same-input action comparison, no integration."""
    def __init__(self,tip):
        super().__init__()
        self.tip = tip
        self.data.site_xpos = np.empty((1,3))
        self.data.site_xpos[0] = tip[0]

    def step(self,u):
        self.i += 1
        self.data.site_xpos[0] = self.tip[self.i]
        return np.zeros(1),None,False,False,None


def same_input(tip_js,z_js):
    # Recompute both algebraic programs. For rehearsed execution only,
    # take the supplied learned pulses, since finding them requires physics.
    tip = np.asarray(tip_js.to_py()).reshape(-1,3)
    z = np.asarray(z_js.to_py()).reshape(-1,3) if policy=="rehearsed" else plain.motor.feedforward(ref)
    return plain.track.run_gym(SuppliedInputs(tip),ref,z,policy,sigma,seed=91000+j)["action"].reshape(-1)


class PracticeCheck:
    def __init__(self):
        self.i = -1

    def reset(self):
        self.i += 1
        self.iter = iter(trials[self.i])

    def pos(self):
        return next(self.iter)[1]

    def step(self,u):
        expected,tip = next(self.iter)
        if not np.array_equal(u,expected):
            raise ValueError("Trace changed a rehearsal command")
        return tip


def verify_actions():
    # Plain Python, no instrumentation. Supply measured browser fingertips.
    z = (plain.motor.practice(PracticeCheck(),ref)[0] if policy=="rehearsed"
         else plain.motor.feedforward(ref))
    r = plain.track.run_gym(SuppliedInputs(np.array(witnessed)),ref,z,policy,sigma,seed=91000+j)
    if not np.array_equal(r["action"],trial.gi_frame.f_locals["data"]["action"]):
        raise ValueError("Trace changed a scored command")


def advance():
    try:
        key = next(trial)
    except StopIteration:
        return ""
    stack = []
    frame = trial
    while frame is not None:
        loc = frame.gi_frame.f_locals
        stack.append(frame.gi_code.co_qualname.replace("._initialize",".__init__"))
        frame = frame.gi_yieldfrom
    v = None
    if plain:
        if key=="A35":
            trials.append([None])
        if key=="A38" and trials:
            trials[-1].append(loc["u"].copy())
        if key=="M56" and stack[-2]=="practice":
            trials[-1] = list(zip(trials[-1],loc["path"],strict=True))
        if key=="T31" or key=="T50":
            witnessed.append(point.copy())
        if key=="T82":
            verify_actions()
    if key=="T72":
        v = len(ref)-1
    elif key=="T31":
        v = loc["control"] is not None
    elif key=="T33":
        v = [loc["seed"],loc["noise"]]
    elif key=="T40":
        v = float(np.max(np.abs(loc["shake"][loc["t"]])))
    elif key=="T41":
        provisional[:] = loc["actions"][loc["i"]]
        v = loc["i"]
    elif key=="T77":
        v = float(np.max(np.abs(loc["z"])))
    elif key=="T82":
        v = loc["row"]
    elif key=="A38":
        action[:] = provisional[:] = loc["u"]
    elif key=="M26":
        v = loc["passes"]
    elif key=="M51":
        v = loc["_return_value"].shape
    elif key=="M56":
        v = loc["_return_value"].tolist()
    elif key=="M66":
        v = loc["gain"].shape
    elif key=="M67":
        v = len(loc["_return_value"])
    elif key=="M72":
        x = loc["_return_value"]
        v = 1 if x.ndim==1 else len(x)
        provisional[:] = x if v==1 else x[0]
    elif key=="M87":
        v = loc["tip"].tolist()
    elif key=="M91":
        v = loc["ext"].tolist()
    elif key=="M92":
        v = loc["_return_value"].tolist()
    elif key=="M99":
        v = loc["n"]
    elif key in ("M112","M115"):
        v = float(loc["quality"])
    elif key=="M119":
        v = float(np.max(np.abs(loc["bump"])))
    out = json.dumps([key,stack,gates,v])
    gates.clear()
    return out
