"""Run Gymnasium v5 and unmodified PromptPO snapshots in one browser worker."""
import ast
import json
import math
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace

import numpy as np
from js import pp_world

BASE = "direct_policy_learning.observations"
TRACE = False
history = []
owners = {}
current = None


def module(name):
    mod = ModuleType(name)
    sys.modules[name] = mod
    return mod


class Box:
    def __init__(self, low, high, shape, dtype):
        self.shape = shape
        self.dtype = dtype


class Pickle:
    def __init__(self, *args, **kwargs):
        pass


class Model:
    """Shape information for the in-memory MJB, without a native GL renderer."""
    def __init__(self, m):
        self.nq, self.nv, self.nu, self.na = m.nq, m.nv, m.nu, 0
        self.opt = SimpleNamespace(timestep=m.tick)


class Data:
    def __init__(self, m):
        self.act = np.empty(0)
        self.ctrl = np.zeros(m.nu)
        self.values = np.empty(m.nq + 2*m.nv + 9*m.nbody + 3*m.nsite)
        i = 0
        for name, shape in [
            ("qpos", (m.nq,)), ("qvel", (m.nv,)), ("xpos", (m.nbody,3)),
            ("site_xpos", (m.nsite,3)), ("qfrc_constraint", (m.nv,)), ("cfrc_ext", (m.nbody,6))
        ]:
            n = math.prod(shape)
            setattr(self, name, self.values[i:i+n].reshape(shape))
            i += n
        assert i == self.values.size
        self.bodies = [SimpleNamespace(xpos=x) for x in self.xpos]
        self.names = dict(zip(m.bodies, self.bodies))

    def body(self, key):
        if isinstance(key, str):
            return self.names[key]
        return self.bodies[key]

    def refresh(self):
        self.values[:] = np.frombuffer(pp_world.read().to_py(), "<f8")


# Gymnasium's base methods retain the order mj_step -> mj_rnePostConstraint.
# Only the latter needs to copy data to Python. There is no intervening read.
class Physics:
    @staticmethod
    def mj_resetData(model, data):
        pp_world.reset()
        data.ctrl.fill(0)
        data.refresh()

    @staticmethod
    def mj_forward(model, data):
        pp_world.forward(data.qpos, data.qvel)
        data.refresh()

    @staticmethod
    def mj_step(model, data, nstep):
        pp_world.step(data.ctrl, nstep)

    @staticmethod
    def mj_rnePostConstraint(model, data):
        pp_world.post()
        data.refresh()


class Sampling(np.random.Generator):
    # Native NumPy 2.2.6 on the reference arm64 system contracts the affine
    # transform in Generator.uniform. The browser's NumPy does not. Draw
    # the same PCG64 values, rounding once for each of the v5 reset calls.
    def uniform(self, low, high, size):
        return np.array([math.fma(high-low, x, low) for x in self.random(size)])


class Host:
    def __init__(self, xml_file, frame_skip, **kwargs):
        assert xml_file == meta.xml and frame_skip == meta.skip
        self.model = Model(meta)
        self.data = Data(meta)
        Physics.mj_resetData(self.model, self.data)
        self.init_qpos = self.data.qpos.copy()
        self.init_qvel = self.data.qvel.copy()
        self.frame_skip = frame_skip
        self.render_mode = None
        self.unwrapped = self

    def reset(self, *, seed):
        self.np_random = Sampling(np.random.PCG64(seed))

    def _get_reset_info(self):
        return {}


def gymnasium(root):
    # Retain the exact base reset, observation helpers, timing and simulation
    # methods. Constructor plumbing, rendering and installation checks are
    # provided by this adapter. The v5 task file itself runs in full.
    namespace = {"np": np, "NDArray": np.ndarray, "mujoco": Physics, "Host": Host}
    base = "mujoco_env.py"
    tree = ast.parse((root / (base+".txt")).read_bytes(), base)
    cls = next(x for x in tree.body if isinstance(x, ast.ClassDef) and x.name == "MujocoEnv")
    selected = {"set_state", "_step_mujoco_simulation", "get_body_com", "reset", "dt",
                "do_simulation", "state_vector"}
    cls.body = [x for x in cls.body if isinstance(x, ast.FunctionDef) and x.name in selected]
    assert len(cls.body) == len(selected)
    cls.bases = [ast.Name("Host", ast.Load())]
    tree.body = [cls]
    exec(compile(ast.fix_missing_locations(tree), base, "exec"), namespace)
    gym = module("gymnasium")
    gym.utils = SimpleNamespace(EzPickle=Pickle)
    gym.spaces = module("gymnasium.spaces")
    gym.spaces.Box = Box
    gym.envs = module("gymnasium.envs")
    gym.envs.mujoco = module("gymnasium.envs.mujoco")
    gym.envs.mujoco.MujocoEnv = namespace["MujocoEnv"]
    task = {}
    exec(compile((root/(meta.gym+".txt")).read_bytes(), meta.gym, "exec"), task)
    return task[meta.envClass]


def watch(fn, name):
    code = fn.__code__
    owners[id(code)] = (code, name)


def path(frame):
    keys = []
    while frame and id(frame.f_code) in owners:
        keys.append(owners[id(frame.f_code)][1])
        frame = frame.f_back
    return keys[::-1]


def called(code, offset, fn, arg):
    if fn is stop or fn is verify or fn is trace_stop:
        return
    key = owners.get(id(getattr(fn, "__code__", None)))
    name = key[1] if key else getattr(fn, "__name__", "")
    if code is Session.play.__code__ and name in ("vars","float","bool"):
        return
    # Record the explicit calls made by the submitted controller and by the
    # environment. The deepest boundary is the binding or a library call.
    if name:
        history.append(path(sys._getframe(1)) + [name])


def monitoring(enable):
    global TRACE
    history.clear()
    if TRACE == enable:
        return
    TRACE = enable
    event = sys.monitoring.events.CALL if enable else 0
    for code, _ in owners.values():
        sys.monitoring.set_local_events(tool, code, event)


def value(x):
    if isinstance(x, dict):
        return {k:value(v) for k,v in x.items()}
    if isinstance(x, np.ndarray):
        return x.tolist()
    if isinstance(x, (tuple,list)):
        return [value(k) for k in x]
    if isinstance(x, np.generic):
        x = x.item()
    if isinstance(x,float) and not math.isfinite(x):
        return str(x)
    return x


def trace_stop(pos, x):
    if TRACE:
        row = [pos, value(x), history.copy(), path(sys._getframe(1))]
        history.clear()
        return row


def stop(kind, x):
    if not TRACE:
        return kind
    row = [sites[kind], value(x), history.copy(), path(sys._getframe(1))]
    history.clear()
    if kind in ("fill", "next"):
        row.append(value(vars(current.obs)))
    elif kind in ("reset", "step"):
        row.append(value(dict(info=current.info, qpos=env.data.qpos, qvel=env.data.qvel,
                              site_xpos=env.data.site_xpos)))
    return row


def verify(shadow, original):
    if (not np.isfinite(original).all() or np.asarray(original).dtype != np.asarray(shadow).dtype
            or not np.array_equal(original, shadow)):
        raise ArithmeticError("Instrumented and original actions disagree")


class Probes(ast.NodeTransformer):
    """Insert actual suspension points without copying policy text into the site."""
    def __init__(self):
        self.sites = []

    def add(self, node, name, expr, kind):
        self.sites.append(dict(pos=node.lineno, name=name, kind=kind,
                               end=node.end_lineno if kind not in ("if","for") else node.lineno))
        trace = ast.Call(ast.Name("trace_stop", ast.Load()), [ast.Constant(node.lineno), expr], [])
        return ast.copy_location(ast.Expr(ast.Yield(trace)), node)

    def assignment(self, node, target):
        expr = ast.parse(ast.unparse(target), mode="eval").body
        return [node, self.add(node, ast.unparse(target), expr, "assign")]

    def visit_Assign(self, node):
        assert len(node.targets) == 1
        return self.assignment(node, node.targets[0])

    def visit_AugAssign(self, node):
        return self.assignment(node, node.target)

    def visit_Return(self, node):
        name = "_pp_result"
        set_value = ast.copy_location(ast.Assign([ast.Name(name, ast.Store())], node.value), node)
        node.value = ast.Name(name, ast.Load())
        return [set_value, self.add(node, "return", node.value, "return"), node]

    def visit_If(self, node):
        cond = "_pp_test"
        check = ast.copy_location(ast.Assign([ast.Name(cond, ast.Store())], node.test), node)
        node.test = ast.Name(cond, ast.Load())
        pause = self.add(node, "if", node.test, "if")
        return [check, pause, self.generic_visit(node)]

    def visit_For(self, node):
        self.generic_visit(node)
        key = ast.unparse(node.target)
        node.body.insert(0, self.add(node, key, ast.parse(key, mode="eval").body, "for"))
        return node


def controller(src, name):
    # Authoritative class, executed directly from the byte-checked source.
    raw = {}
    exec(compile(src, name, "exec"), raw)
    real = raw[meta.policyClass]
    # A separate stateful instance supplies line stops. Every action is
    # compared with the first instance before stepping, including its dtype.
    tree = ast.parse(src, name)
    klass = next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name == meta.policyClass)
    act = next(n for n in klass.body if isinstance(n,ast.FunctionDef) and n.name == "act")
    probes = Probes()
    probes.visit(act)
    traced = {"trace_stop":trace_stop}
    exec(compile(ast.fix_missing_locations(tree), name, "exec"), traced)
    if meta.arm:
        # Keep NumPy untouched in normal playback. In the explicitly selected
        # diagnostic only, the two policy namespaces bind phase.py for sin/cos.
        raw["np"] = traced["np"] = phase_binding
    inspectable = traced[meta.policyClass]
    watch(inspectable.act, "act*")
    watch(real.act, "act")
    return real, inspectable, sorted(probes.sites, key=lambda x:x["pos"])


class Session:
    def __init__(self, rep, seed):
        self.rep = rep
        self.seed = seed
        self.count = 0
        self.score = self.gym_score = 0.
        self.end = self.limit = self.done = False
        self.events = self.play()

    def play(self):
        real, mirror, _ = programs[self.rep]
        self.state, self.info = env.reset(seed=self.seed)  # @reset
        yield stop("reset", self.state)
        self.policy, shadow = real(), mirror()  # @init
        yield stop("init", vars(self.policy))
        self.obs = Observation()
        self.obs.fill_from_env(env, self.state)  # @fill
        yield stop("fill", self.obs.obs_vector)
        while True:
            self.count += 1
            before = self.obs  # @sense
            yield stop("sense", before.obs_vector)
            proposed = yield from shadow.act(before)
            self.u = self.policy.act(before)  # @act
            verify(proposed, self.u)
            yield stop("act", self.u)
            self.state, self.gym, self.end, _, self.info = env.step(self.u)  # @step
            yield stop("step", self.state)
            self.obs = Observation()
            self.obs.fill_from_env(env, self.state)  # @next
            yield stop("next", self.obs.obs_vector)
            self.m = float(reward.calculate_reward(before, self.u, self.obs))  # @reward
            yield stop("reward", (self.m,self.gym))
            self.score += self.m  # @total
            self.gym_score += float(self.gym)
            self.limit = self.count >= meta.cap
            self.done = self.end or self.limit
            yield stop("total", (self.score,self.gym_score,bool(self.end),self.limit))
            if self.done:
                return


def load(descriptor):
    global meta, env, programs, sites, reward, Observation, tool, phase_binding
    meta = SimpleNamespace(**json.loads(descriptor))
    gym = gymnasium(Path("/pp/gym"))
    env = gym(**({"terminate_when_unhealthy":True} if meta.terminate else {}))
    assert env.dt == meta.dt
    # Register exactly the package imports used in the selected task.
    pkg = module("direct_policy_learning")
    pkg.observations = module(BASE)
    obs_file = Path(meta.programs["observation"]).name
    impl = module(BASE+"."+Path(obs_file).stem)
    reward_file = Path(meta.programs["reward"]).name
    code = Path("/pp")
    exec(compile((code/obs_file).read_bytes(), obs_file, "exec"), vars(impl))
    Observation = getattr(impl, meta.obsClass)
    setattr(pkg.observations, meta.obsClass, Observation)
    rew = {}
    exec(compile((code/reward_file).read_bytes(), reward_file, "exec"), rew)
    reward = rew[meta.rewardClass]()
    if meta.arm:
        assert meta.key in ("ant", "cheetah")
        phase = {}
        exec(compile((code/"phase.py").read_bytes(), "phase.py", "exec"),phase)
        phase_binding = phase["ArmMath"]()
        for fn in [phase["phase_sin"],phase["phase_cos"],phase_binding.sin,phase_binding.cos]:
            watch(fn,fn.__name__)
    programs = {}
    for r in (1,5):
        name = Path(meta.programs[str(r)]).name
        programs[r] = controller((code/name).read_bytes(), name)
    sites = {s.split("# @")[-1]:i for i,s in enumerate((code/"bridge.py").read_text().splitlines(),1)
             if "  # @" in s and not s.lstrip().startswith("if ")}
    assert all(max(s["pos"] for s in item[2]) < min(sites.values()) for item in programs.values())
    watch(Session.play,"episode")
    for cls in (Observation,type(reward),gym,gym.__bases__[0]):
        for key, fn in vars(cls).items():
            if isinstance(fn,property):
                fn = fn.fget
            if hasattr(fn, "__code__") and key not in ("__init__",):
                watch(fn,key)
    for name in ["mj_step","mj_rnePostConstraint","mj_forward","mj_resetData"]:
        watch(getattr(Physics,name),name)
    mon = sys.monitoring
    tool = next(i for i in range(5,-1,-1) if mon.get_tool(i) is None)
    mon.use_tool_id(tool,"promptpo")
    mon.register_callback(tool,mon.events.CALL,called)
    return json.dumps(dict(python=sys.version.split()[0], numpy=np.__version__,
                           sites=sites, policies={k:m[2] for k,m in programs.items()}))


def begin(rep,seed,capture=True):
    global current
    if current is not None:
        current.events.close()
    monitoring(capture)
    current = Session(rep,seed)


def collect(limit):
    rows = []
    for _ in range(limit):
        row = next(current.events)
        rows.append(row)
        if row[0] in (sites["step"], sites["reset"], sites["total"]):
            break
    cycle = max(current.count,1)
    return json.dumps(dict(cycle=cycle,done=bool(current.done),events=rows),allow_nan=False)
