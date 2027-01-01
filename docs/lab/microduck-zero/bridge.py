"""Single-model adapters for the upstream Python harness.

Code under lab/ is copied byte-for-byte. Compile selected functions with
generator stops, keeping their original math, sequencing and branch guards.
The bound C functions and the MuJoCo calls run in separate Wasm instances.
"""
import ast
import ctypes as ct
import json
import math
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace as NS

import numpy as np


class Model:
    @staticmethod
    def from_xml_string(text):
        spec = json.loads(world.parse(text))
        obj = Model()
        obj.joints = spec["joints"]
        obj.njnt = len(obj.joints)
        obj.actuator_trnid = np.array([[i, 0] for i in spec["actuators"]])
        obj.ids = spec["ids"]
        obj.opt = NS(timestep=None)
        obj.stand = np.empty(14)
        world.home.assign_to(obj.stand)
        return obj

    def key(self, name):
        assert name == 'STAND'
        return NS(id=self.ids[0], ctrl=self.stand)

    def joint(self, i):
        return NS(name=self.joints[i])

    def geom(self, name):
        labels = ('floor','left_foot_collision','right_foot_collision')
        return NS(id=self.ids[1 + labels.index(name)])


class Data:
    def __init__(self, model):
        self.qpos = np.empty(21)
        self.qvel = np.empty(20)
        self.ctrl = np.empty(14)
        self.xmat = np.empty((16, 9))
        self.gyro = np.empty(3)
        self.xfrc_applied = np.zeros((16, 6))
        self.feet = {name: NS(xpos=np.empty(3)) for name in ('left_foot','right_foot')}
        self.contact = NS(geom=None)

    def sensor(self, name):
        assert name == 'imu_ang_vel'
        return NS(data=self.gyro)

    def site(self, name):
        return self.feet[name]


def reset_world(m, d, key):
    assert key == m.ids[0]
    world.reset()
    world.control.assign_to(d.ctrl)


def forward(m, d):
    contacts = world.refresh()
    geometry = np.empty(contacts.length, dtype=np.int32)
    contacts.assign_to(geometry)
    d.contact.geom = geometry.reshape(-1, 2)
    world.qpos.assign_to(d.qpos)
    world.qvel.assign_to(d.qvel)
    world.angular.assign_to(d.gyro)
    world.matrix.assign_to(d.xmat[1])
    world.left.assign_to(d.feet["left_foot"].xpos)
    world.right.assign_to(d.feet["right_foot"].xpos)
    d.time = world.e.clock_s()


def advance(m, d, n):
    for i in range(n):
        world.step(i)
        if dbg.record and dbg.physics(i):
            yield 'solve'


def preset(cls, lib, name):
    fields = np.empty(38)
    source = dict(zero_default_gait=cpu.walk, zero_sprint_gait=cpu.sprint)
    source[name].assign_to(fields)
    return cls(*fields)


def execute(pending):
    if dbg.record:
        dbg.events.append(["c", [], dbg.stack.copy()])
    while pending:
        yield "c"
        pending = cpu.resume()
    return 0


class Firmware:
    def zero_reset(self, state, mode, home):
        cpu.home.assign(np.ctypeslib.as_array(home))
        code = yield from execute(cpu.begin(mode))
        state.home[:], state.mode = home[:], mode
        return code

    def zero_step(self, state, obs, dt, out, profile=None):
        cpu.obs.assign(np.frombuffer(obs, dtype=np.float64))
        if profile is not None:
            cpu.gait.assign(np.frombuffer(profile, dtype=np.float64))
        code = yield from execute(cpu.tick(dt, profile is not None))
        cpu.out.assign_to(np.ctypeslib.as_array(out.target))
        live = np.empty(6)
        cpu.state.assign_to(live)
        out.finished = int(live[0])
        state.yaw_avg = live[1]
        state.braking, state.elapsed_us, state.brake_us, state.last_dt_us = map(int, live[2:])
        return code

    zero_step_gait = zero_step


def display(x):
    if isinstance(x, np.generic):
        return x.item()
    if isinstance(x, (int,float,str,bool)) or x is None:
        return x
    if isinstance(x, (ct.Array, list, tuple, set)):
        return [display(v) for v in x] if len(x)<=14 else len(x)
    if isinstance(x, np.ndarray):
        if x.size <= 14: return x.tolist()
        return " × ".join(map(str, x.shape))
    if isinstance(x, dict):
        return {k:display(v) for k,v in x.items()}
    return type(x).__name__


class Debug:
    record = True
    mode = ""
    target = None
    stage = "new"

    def __init__(self):
        self.spec = []
        self.events = []
        self.stack = []
        self.pulse = self.done = 0
        self.last = None
        self.summary = None

    def begin(self):
        self.stack.clear()
        self.events.clear()
        self.pulse = self.done = 0
        self.summary = self.last = None

    def define(self, file, name, first, last, action):
        self.spec.append(dict(file=file, fn=name, first=first, last=last, action=action))
        return len(self.spec)-1

    def mark(self, ix, fields):
        info = self.spec[ix]
        if info["action"]=="enter":
            self.stack.append([info["file"],info["fn"]])
        if self.record:
            shown = [[key,display(value)] for key,value in fields.items()]
            self.events.append([ix,shown,self.stack.copy()])
        if info["action"]=="leave":
            self.stack.pop()
        return self.record and (self.mode=="line" or self.mode=="until" and
                                self.target[0]==info["file"] and info["first"]<=self.target[1]<=info["last"])

    def physics(self, i):
        fields = dict(step=i+1, t=world.e.clock_s(), x=world.qpos[0], z=world.qpos[2],
                      contact=world.e.support())
        return self.mark(self.solver,fields) or self.mode=="solve"

    def append(self, log):
        self.pulse = len(log)
        self.last = log[-1]


dbg = Debug()
dbg.solver = dbg.define("tools/world.c", "advance", 72, 72, "native")
# Nested calls and blocking operations. Other calls keep their ordinary Python ABI.
GENERATORS = {
    "self.reset", "self.lib.zero_reset", "self.lib.zero_step", "self.lib.zero_step_gait",
    "reset", "Zero", "policy.step", "mj.mj_step", "support_stats", "sway_stats", "middle_speed",
}


class Stops(ast.NodeTransformer):
    def __init__(self, filename, fn):
        self.file, self.fn = filename, fn

    def notice(self, node, fields=None, kind="line", first=None, last=None):
        ix = dbg.define(self.file, self.fn, first or node.lineno, last or node.end_lineno, kind)
        entries = ", ".join(f"{k!r}: ({v})" for k,v in (fields or {}).items())
        # Keep the function stack accurate even when skipping unobserved
        # iterations. Do not evaluate the display expressions in fast mode.
        prefix = "" if kind in ("enter","leave") else "_dbg.record and "
        code = f"if {prefix}_dbg.mark({ix}, {{{entries}}}): yield 'py'"
        return ast.copy_location(ast.parse(code).body[0],node)

    def snippet(self, node, text):
        return [ast.copy_location(stmt,node) for stmt in ast.parse(text).body]

    def visit_Call(self, node):
        name = ast.unparse(node.func)
        self.generic_visit(node)
        if name in GENERATORS:
            return ast.copy_location(ast.YieldFrom(node),node)
        return node

    def visit_Assign(self, node):
        original = ast.unparse(node.targets[0])
        names = [v.id for target in node.targets for v in ast.walk(target)
                 if isinstance(v, ast.Name) and isinstance(v.ctx, ast.Store)]
        fields = {n:n for n in names}
        expr = ast.unparse(node.value)
        event = []
        if isinstance(node.value, ast.Call) and ast.unparse(node.value.func) in GENERATORS:
            event.append(self.notice(node,{},'call'))
        self.generic_visit(node)
        event.append(node)
        if original == "d.ctrl[:]":
            event += self.snippet(node,"_host.control.assign(d.ctrl)")
            fields = {"ctrl":"d.ctrl"}
        elif original.startswith("d.xfrc_applied"):
            event += self.snippet(node,"_host.force.assign(d.xfrc_applied[1])")
            fields = {"F":"d.xfrc_applied[1, :2]","i":"i","push_tick":"push_tick"}
        elif original.startswith("obs."):
            names = [ast.unparse(e) for e in node.targets[0].elts] if isinstance(
                node.targets[0], ast.Tuple) else [original.removesuffix("[:]")]
            fields = {n:n for n in names}
        elif original == "d" and expr.startswith("reset("):
            fields = {"q":"d.qpos[7:]"}
        elif original=="stable":
            fields["max |v|"] = "np.linalg.norm(a[-20:, 6:9],axis=1).max()"
        event.append(self.notice(node,fields))
        return event

    def visit_If(self, node):
        condition = node.test
        line = condition.end_lineno
        self.generic_visit(node)
        store = ast.copy_location(ast.Assign(targets=[ast.Name(id="_guard",ctx=ast.Store())],
                                             value=node.test),node)
        node.test = ast.copy_location(ast.Name(id="_guard",ctx=ast.Load()),node)
        prefix=[]
        if any(isinstance(n,ast.YieldFrom) for n in ast.walk(store)):
            prefix.append(self.notice(node,{},'call',last=line))
        fields={"test":"bool(_guard)"}
        if self.fn=="run" and node.lineno==94:
            fields.update(tilt="tilt",z="d.qpos[2]",finished="finished")
        return [*prefix,store,self.notice(node,fields,"test",last=line),node]

    def visit_For(self, node):
        self.generic_visit(node)
        name=ast.unparse(node.target)
        node.body.insert(0,self.notice(node,{name:name},"loop",last=node.lineno))
        if self.fn=="run":
            node.body+=self.snippet(node,"if i + 1 < round(limit * HZ): yield 'beat'")
            return self.snippet(node,"yield 'ready'")+[node]
        return node

    def visit_Expr(self, node):
        if isinstance(node.value, ast.Constant):
            return node
        expr=ast.unparse(node.value)
        fields={}
        before=[]
        if expr.startswith(("mj.mj_step(","self.reset(")):
            before=[self.notice(node,{},'call')]
        self.generic_visit(node)
        after=[]
        if expr.startswith("log.append("):
            after=self.snippet(node,"_dbg.append(log)")
            fields=dict(samples="len(log)", t="d.time", left="log[-1][11]",right="log[-1][12]")
        elif expr.startswith("mj.mj_forward("):
            fields=dict(t="d.time",x="d.qpos[0]",z="d.qpos[2]",gyro="d.gyro")
        elif expr.startswith("mj.mj_resetDataKeyframe("):
            fields=dict(ctrl="d.ctrl")
        elif expr.startswith("stats.update("):
            fields=dict(stats="stats")
        elif expr.startswith("times.append("):
            fields=dict(times="times")
        return [*before,node,*after,self.notice(node,fields)]

    def visit_Break(self, node):
        return [self.notice(node,{},"break"),node]

    def visit_Return(self, node):
        self.generic_visit(node)
        value=ast.copy_location(ast.Assign(targets=[ast.Name(id="_value",ctx=ast.Store())],
                                           value=node.value),node)
        node.value=ast.copy_location(ast.Name(id="_value",ctx=ast.Load()),node)
        return [value,self.notice(node,{"return":"_value"},"leave"),node]


def compile_steps(fn, cls=None):
    file = 'lab/'+Path(fn.__code__.co_filename).name
    name = fn.__qualname__
    tree=ast.parse(Path(fn.__code__.co_filename).read_text(), filename=file)
    owner=next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name==cls) if cls else tree
    node=next(n for n in owner.body if isinstance(n,ast.FunctionDef) and n.name==fn.__name__)
    stops=Stops(file,name)
    node=stops.visit(node)
    args={a.arg:a.arg for a in node.args.args if a.arg not in ('self','d','m','trace','gait','a')}
    node.body.insert(0,stops.notice(node,args,"enter",last=node.lineno))
    if not isinstance(node.body[-1],ast.Return):
        node.body.append(stops.notice(node,{},"leave",first=node.end_lineno))
    tree=ast.fix_missing_locations(ast.Module(body=[node],type_ignores=[]))
    globals_=fn.__globals__
    globals_.update(_dbg=dbg,_host=world)
    result={}
    exec(compile(tree,file,"exec"),globals_,result)
    return result[fn.__name__]


def setup(simulator,controller):
    global world,cpu,model,program,score,jobs,trace_program
    world,cpu=simulator,controller
    sys.path.insert(0,"/microduck")
    mj=sys.modules["mujoco"]=ModuleType("mujoco")
    mj.MjModel,mj.MjData=Model,Data
    mj.mj_resetDataKeyframe=reset_world
    mj.mj_step,mj.mj_forward=advance,forward
    from lab import policy as P, sim as S, experiments as E
    from tasks import catalog
    assert ct.sizeof(P._Input)==23*8 and ct.sizeof(P.Gait)==38*8
    lib=Firmware()
    P._library=lambda:lib
    P.Gait.in_dll=classmethod(preset)
    jobs=catalog()
    model=S.model()
    world.e.timestep(model.opt.timestep)

    init=compile_steps(P.Zero.__init__,'Zero')
    P.Zero.reset=compile_steps(P.Zero.reset,'Zero')
    P.Zero.step=compile_steps(P.Zero.step,'Zero')
    def boot(*args):
        obj=P.Zero.__new__(P.Zero)
        yield from init(obj,*args)
        return obj
    S.Zero=boot
    S.reset=compile_steps(S.reset)
    S.math=NS(atan2=cpu.atan2 or math.atan2, acos=math.acos,isclose=math.isclose)
    program=compile_steps(S.run)
    for key in ("support_stats", "sway_stats", "middle_speed"):
        setattr(E,key,compile_steps(getattr(E,key)))
    score=compile_steps(E.summarize)
    return json.dumps(dict(python=sys.version.split()[0],numpy=np.__version__,sites=dbg.spec,
                           cases=list(jobs),fields=P.Gait.names,joints=P.JOINTS,modes=P.MODES))


def trial(name):
    global data
    job=jobs[name]
    data=yield from program(model,**job)
    dbg.summary=yield from score(job["task"],data)
    dbg.done=True
    yield "done"


def begin(name, record=True):
    global active
    dbg.begin()
    active=trial(name)
    return run("init",record)


def run(mode="beat", record=True, file="", line=0):
    if dbg.done:
        return "done"
    dbg.mode,dbg.record,dbg.target=mode,record,(file,line)
    if dbg.stage in ("beat","ready","done"):
        dbg.events.clear()
    dbg.stage=next(active)
    return dbg.stage


def detail():
    return json.dumps(dict(last=dbg.last,summary=dbg.summary,stage=dbg.stage,
                           pulses=dbg.pulse,events=dbg.events),allow_nan=False)


def log_array():
    return data


def result():
    return json.dumps(dbg.summary,allow_nan=False)
