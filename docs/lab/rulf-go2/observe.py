"""Stop at completed controller statements. A frame runs exactly two mj_steps.

The original functions remain available to direct(). The simulation and its nested
run methods acquire suspension points. Short-lived branch values come from
Python's own line events inside the unchanged functions.
"""
import ast
import inspect
import textwrap
from types import CodeType

from engine.go2_v20 import fourteen

monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, "Rulf trace")
labels = {}
watch_lines = {}
seen = []
pending = []
clock = 0
active = False
stream = None
prior_force = 0.
stage = None
scheduled = None


def route(frame):
    path = []
    while frame:
        name = labels.get(frame.f_code)
        if name:
            path.append(name)
        frame = frame.f_back
    return " › ".join(reversed(path))


def entered(code, offset):
    if not active:
        return
    path = route(sys._getframe(1))
    if seen and seen[-1]["path"] == path:
        seen[-1]["n"] += 1
    else:
        seen.append({"path":path,"n":1})


def event(frame, op, *args):
    global clock, prior_force, stage
    if op == "imu":
        clock += 1
    e = dict(op=op, items=args, cycle=clock, owner=route(frame), calls=seen.copy())
    seen.clear()
    if op == "start":
        e["cycleEnd"] = e["yieldFrame"] = True
        e["prep"] = scheduled
    if op == "force":
        if args[1] != prior_force:
            e["yieldFrame"] = True
        prior_force = args[1]
    if op in ("action","archive") and (op=="action" or args[1]):
        e["yieldFrame"] = True
    if op == "peaks":
        e["cycleEnd"] = args[0] % 2 == 0 and args[0] != sim._STEPS
    if op == "result":
        e["last"] = e["cycleEnd"] = True
        stage = args[0]
        e["result"] = normalized(stage)
        del e["items"]
    return e


def stop(op, *args):
    return event(sys._getframe(1),op,*args)


def branch(code, line):
    if not active or line not in watch_lines[code]:
        return
    frame = sys._getframe(1)
    values = frame.f_locals
    op, extract = watch_lines[code][line]
    pending.append(event(frame,op,*extract(values)))


def drain():
    yield from pending
    pending.clear()


monitor.register_callback(tool,monitor.events.PY_START,entered)
monitor.register_callback(tool,monitor.events.LINE,branch)


def track(fn, name, checks=None):
    code = fn if isinstance(fn,CodeType) else fn.__code__
    labels[code] = name
    flags = monitor.events.PY_START
    if checks:
        watch_lines[code] = checks
        flags |= monitor.events.LINE
    monitor.set_local_events(tool,code,flags)


def fork(fn, points, handoff=None):
    # All inserted stops follow source statements. Leave every expression
    # intact, including Python's short circuits and conditional returns.
    text, start = inspect.getsourcelines(fn)
    tree = ast.parse(textwrap.dedent("".join(text)))
    ast.increment_lineno(tree,start-1)
    missing = set(points)

    class Stops(ast.NodeTransformer):
        def pause(self, node):
            if node.lineno == handoff:
                # The extracted run methods retain the original super()'s
                # lexical owner and their bound nonlocal values.
                call = node.value
                assert isinstance(call,ast.Call) and call.func.attr=="run"
                receiver = call.func.value
                if isinstance(receiver,ast.Call):
                    assert receiver.func.id=="super" and not receiver.args
                    receiver.args = [ast.Name("_owner",ast.Load()),ast.Name("self",ast.Load())]
                node.value = ast.copy_location(ast.YieldFrom(call),call)
            return self.after(node)

        def visit_Assign(self, node):
            return self.pause(node)

        def visit_Return(self, node):
            return self.pause(node)

        def visit_AugAssign(self,node):
            return self.after(node)

        def visit_Expr(self, node):
            return self.after(node)

        def after(self,node):
            if node.lineno not in missing:
                return node
            missing.remove(node.lineno)
            expr = points[node.lineno]
            extra = ast.parse("yield from _drain()" if expr is None else "yield _stop("+expr+")").body[0]
            ast.increment_lineno(extra,node.lineno-1)
            return [node,extra]

    tree=Stops().visit(tree)
    if missing:raise ValueError("Missing Rulf operations "+str(missing))
    closure=inspect.getclosurevars(fn).nonlocals
    namespace=dict(fn.__globals__,_stop=stop,_drain=drain,_owner=closure.get("__class__"),**closure)
    exec(compile(ast.fix_missing_locations(tree),fn.__code__.co_filename,"exec"),namespace)
    return namespace[fn.__name__]


original_run = sim.Policy.run
original_receipt = sim._Controller.run
receipt = fork(original_receipt,{},66)
walking = fork(sim.Policy.run, {
    195:"'imu', round(1000*t), roll, pitch, yaw, gyro",
    202:"'stance', phases, support, ramp",
    222:"'position', self.ox, self.oy, self.vx, self.vy",
    228:"'terrain', self.d.copy(), self.w, bool(self.active)",
    341:None,
    475:"'blend', self.mode14, gain, speed",
    479:"'turn', off_y, rot",
    483:"'lift', da, dp, lift8",
    517:"'leg', k, x, y, z, qa, qb, qc",
    527:"'motor', commands.copy()"
})
simulate = fork(sim._simulate, {
    194:"'start', init, q.tolist()",
    203:"'order', control.tolist()",
    204:"'force', i, float(data.xfrc_applied[body,1])",
    207:"'physics', i+1, q.tolist(), float(vel[0])",
    212:"'peaks', i+1, float(peaks.first), float(peaks.second), float(peaks.cross), float(peaks.tilt), float(peaks.yaw), float(peaks.stop)",
    230:"'result', result"
},handoff=202)


def by_keys(*keys):
    return lambda v: tuple(v[k] for k in keys)


def delta(v):
    h=v["history"]
    lag=v["rule"]["window_ms"]//4
    return v["delta"],v["rule"]["threshold_mrad_s"],h[-1-lag][1],h[-1][1]


track(simulate,"_simulate")
track(walking,"Policy.run")
track(receipt,"_Controller.run")
track(sim._Controller.decide14,"_Controller.decide14",{97:("action",by_keys("tick","action","legal"))})
track(sim.Policy.think14,"Policy.think14",{177:("gate",by_keys("tick","k","delay","eligible"))})
track(sim.Policy.decide14,"Policy.decide14")
track(sim.Policy.sense,"Policy.sense")
track(sim._Peaks.update,"_Peaks.update")
track(sim._Peaks.result,"_Peaks.result")
track(mj_forward,"mj_forward")
track(mj_step,"mj_step")
for name in ("rpy","ik","memory","choose","preview","decide","smooth","clip"):
    track(getattr(fourteen,name),name)
for name in ("state14","timing14","rearm14","action13"):
    track(getattr(fourteen,name).run,name+".run")
track(decision.early,"decision.early",{45:("early",lambda v:(v["score"],v["x"][1],v["x"][11],v["phase"]))})
track(decision.select,"decision.select",{66:("delta",delta)})
track(extend.frozen,"extend.frozen")
track(extend.later_choice,"extend.later_choice",{38:("later",delta)})
track(r37._choose,"_choose",{
    28:("raw",lambda v:(v["x"][10],)),
    30:("middle",lambda v:(v["score"],v["x"][10]))
})
for code in options.__code__.co_consts:
    if isinstance(code,CodeType) and not code.co_name.startswith("<"):
        track(code,code.co_name)


def instrument(config):
    global active,clock,prior_force,scheduled
    scene,mode,cut = parse(config)
    kwargs,extra = options(scene,mode,cut)
    if mode in ("V20","V29","raw"):
        # _controller creates this class per rollout. Register its actual code.
        c=kwargs["point"].controller
        type(c).run=fork(type(c).run,{},58)
        track(c.run,"Controller.run")
        track(c.decide14,"Controller.decide14",{50:("archive",by_keys("tick","action"))})
    scheduled = None
    if extra is not None:
        ref, offer = extra
        scheduled = dict(tick=offer[0] if offer else None,metrics=ref["metrics"],history=ref["history"])
    clock = 0
    prior_force = 0.
    pending.clear()
    seen.clear()
    sim.Policy.run=walking
    sim._Controller.run=receipt
    active=True
    try:
        for item in simulate(scene,params,**kwargs):
            if item.get("last") and extra is not None:
                y=item["result"]
                if offer:
                    end=offer[1]
                    original=ref["calls14"][:end]
                    replay=stage["calls14"][:end]
                    go2.equal(original,replay,"V20 calls through the offer")
                else:
                    go2.equal(y["history"],ref["history"],"Frozen fallback")
            yield item
    finally:
        active=False
        sim.Policy.run=original_run
        sim._Controller.run=original_receipt


def start(config):
    global stream
    if stream is not None:stream.close()
    stream=instrument(config)


def resume(count, cycles):
    global stream
    out=[]
    for _ in range(count):
        item=next(stream)
        out.append(item)
        if item.get("last"):
            stream.close()
            stream=None
            break
        if cycles:
            if item.get("yieldFrame"):break
            if item.get("cycleEnd"):
                cycles-=1
                if not cycles:break
    return encode(out)
