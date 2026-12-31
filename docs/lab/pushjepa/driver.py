"""Cooperative source stepping for a fixed, verified collection of functions.

Yield at executed statements, preserving call short-circuiting, loop order,
exceptions and returns. Never feed the display or evaluation poses to Policy.
"""
import ast
from collections import deque
import inspect
from types import SimpleNamespace
import time

events = 0
tick_stride = 1
fits = []

def fitted(pair):
    fits.append([float(pair[0]), *pair[1].tolist()])
    return pair

def capture(camera):
    frame = camera.render()
    if inspect.isgenerator(frame):
        return (yield from frame)
    return frame

def event(source, kind, line=None):
    tag = ast.Expr(ast.Yield(ast.Constant((line or source.lineno,kind))))
    return ast.copy_location(tag,source)

class Breakpoints(ast.NodeTransformer):
    # Functions retain the pinned file/line numbers. Each selected direct call
    # delegates to its yielding twin. Nested generator expressions stay local.
    def __init__(self, name, extra):
        self.name = name
        self.calls = extra

    def visit_FunctionDef(self,node):
        if node.name == "refine":
            ret = node.body[-1]
            assert isinstance(ret,ast.Return)
            ret.value = ast.copy_location(ast.Call(ast.Name("_fitted",ast.Load()),[ret.value],[]),ret)
        return node

    def visit_Call(self,node):
        self.generic_visit(node)
        key = ast.unparse(node.func)
        if key == "renderer.render":
            node = ast.copy_location(ast.Call(ast.Name("_capture",ast.Load()),[node.func.value],[]),node)
        elif key in self.calls:
            if "." not in key:
                node.func = ast.copy_location(ast.Name("_trace_"+key,ast.Load()),node.func)
        else:
            return node
        return ast.copy_location(ast.YieldFrom(node),node)

    def visit_If(self,node):
        self.generic_visit(node)
        var = "_condition"
        store = ast.Assign([ast.Name(var,ast.Store())],ast.Call(ast.Name("bool",ast.Load()),[node.test],[]))
        node.test = ast.copy_location(ast.Name(var,ast.Load()),node)
        return [ast.copy_location(store,node),event(node,"test"),node]

    def visit_For(self,node):
        if self.name=="run" and node.lineno==141:
            # Leave the physicist's order intact, including all collision
            # checks. A movement step corresponds to a completed mj_step.
            check = ast.parse("if (k+1) % _stride() == 0 or k+1 == len(ctrl): pass").body[0]
            check.body = [event(node,"tick",143)]
            ast.increment_lineno(check,node.lineno-1)
            node.body.append(check)
            return node
        if self.name=="estimate" and node.lineno==71:
            node.body.append(event(node,"match",74))
            return node
        self.generic_visit(node)
        node.body.insert(0,event(node,"for"))
        return node

    def visit_Return(self,node):
        self.generic_visit(node)
        store = ast.Assign([ast.Name("_value",ast.Store())],node.value)
        node.value = ast.copy_location(ast.Name("_value",ast.Load()),node)
        return [ast.copy_location(store,node),event(node,"return"),node]

    def regular(self,node):
        self.generic_visit(node)
        if isinstance(node,ast.Expr) and isinstance(node.value,ast.Constant):
            return node
        return [node,event(node,"line")]

    visit_Assign = regular
    visit_AugAssign = regular
    visit_Expr = regular

files = {}
seen = {}
recent = deque(maxlen=9)
def yielding(fn, *calls):
    module = sys.modules[fn.__module__]
    path = Path(module.__file__)
    tree = ast.parse(path.read_text())
    node = next(n for n in ast.walk(tree) if isinstance(n,ast.FunctionDef)
                and n.name==fn.__name__ and n.lineno==fn.__code__.co_firstlineno)
    for op in ast.walk(node):
        if isinstance(op,(ast.Assign,ast.AugAssign,ast.For)):
            dst=op.targets[0] if isinstance(op,ast.Assign) else op.target
            seen[(fn.__qualname__,op.lineno)]=[t.id for t in ast.walk(dst) if isinstance(t,ast.Name)][:3]
    seen[(fn.__qualname__,node.lineno)]=[a.arg for a in node.args.args if a.arg!="self"][:4]
    body = ast.Module(body=node.body,type_ignores=[])
    Breakpoints(node.name,calls).visit(body)
    node.body = [event(node,"enter"),*body.body]
    out = ast.fix_missing_locations(ast.Module(body=[node],type_ignores=[]))
    scope = dict(vars(module),_stride=lambda:tick_stride,_fitted=fitted,_capture=capture)
    for key in calls:
        if "." not in key:
            scope["_trace_"+key]=globals()["_trace_"+key]
    exec(compile(out,str(path),"exec"),scope)
    result = scope[node.name]
    files[result.__code__]=(str(path.relative_to("/task")),fn.__qualname__)
    return result

_trace_ik = yielding(arm.ik)
_trace_stroke = yielding(arm.stroke,"ik")
_trace_estimate = yielding(vision.estimate)
_trace_level = yielding(sensors.level)
_trace_candidates = yielding(policy.candidates)
_trace_polygons = yielding(policy.polygons)
_trace_cost = yielding(policy.cost)
_trace_clearance = yielding(policy.clearance)
_trace_clear = yielding(policy.clear,"polygons")
_trace_errors = yielding(letters.errors)

class LivePolicy(policy.Policy):
    decide = yielding(policy.Policy.decide,"self.choose")
    choose = yielding(policy.Policy.choose,"cost","candidates","clear","clearance")

class LiveSensor(sensors.Sensor):
    render = yielding(sensors.Sensor.render,"level")

class LiveSim(sim.Sim):
    push = yielding(sim.Sim.push,"stroke","self.run")
    run = yielding(sim.Sim.run)
    settle = yielding(sim.Sim.settle,"ik","self.run")

_loop = yielding(evaluate.loop,"estimate","policy.decide","env.push","env.settle","errors")

def stackframes():
    gen = driver
    while inspect.isgenerator(gen):
        if gen.gi_code in files:
            path,name = files[gen.gi_code]
            yield path,name,gen.gi_frame
        gen = gen.gi_yieldfrom

def check_layout(raw):
    try:
        letters.valid(np.asarray(json.loads(raw), dtype=float))
        return ""
    except (ValueError, TypeError) as e:
        return str(e)

def begin(seed,mode,check=False,manual=None):
    global driver,env,view,tick_stride,diagnostics,seed_for_model,session,finished,events
    assert type(seed) is int and 0 <= seed < 1000000000
    assert mode in ("main","direct","raw","level","stress","stress-raw","stress-level")
    seed_for_model = seed
    diagnostics = check
    stress = mode.startswith("stress")
    if stress and str(seed) not in spec["variants"]:
        raise ValueError("Unsupported stress layout")
    if "driver" in globals():
        driver.close()
    masks.clear()
    recent.clear()
    controls.clear()
    sampled = letters.sample(seed)
    initial = sampled if not manual else letters.valid(np.asarray(json.loads(manual), dtype=float))
    env = sim.Sim(initial,seed,stress=stress,scan=True)
    env.__class__ = LiveSim
    camera = Renderer(env.m,vision.HEIGHT,vision.WIDTH)
    camera.enable_depth_rendering()
    if mode.split("-")[-1] in ("raw","level"):
        camera = LiveSensor(camera,seed,mode.endswith("level"))
    session = dict(seed=seed,mode=mode,stress=stress,manual=bool(manual),sampled=sampled.tolist(),initial=initial.tolist(),
        table=float(env.m.geom("table").friction[0]),tip=float(env.m.geom("tip").friction[0]),
        mass=[float(env.m.body(n).mass[0])*1000 for n in "JEPA"])
    view = dict(session=session,phase="scan",round=0,pushes=0)
    events = 0
    finished = None
    driver = _loop(env,seed,initial,stress,None,camera,LivePolicy(mode=="direct"))
    return advance("step",1)

def mask_record(d):
    z=d["depth"]
    engine.input(z,d['mask'])
    if diagnostics:
        on=d['mask']
        masks.append(dict(depth=hashlib.sha256(z.tobytes()).hexdigest(),
            mask=hashlib.sha256(np.packbits(on).tobytes()).hexdigest(),on=int(on.sum())))

def wanted(name,line,kind,d):
    """Update only after the corresponding calculation. Return autoplay stops."""
    global finished
    if name=="loop":
        if line==56:
            n=len(d["actions"])
            view.clear()
            view.update(session=session,phase="scan",round=n,pushes=n)
        if line==66:
            view["observed"]=d["obs"].tolist()
        if line==68:
            view.update(phase="goal",dx=d["dx"].tolist(),da=d["da"].tolist(),close=bool(d["close"]))
        if line==69:
            mv=d["move"]
            view.update(phase="decision",move=None if mv is None else [mv[0],*mv[1].tolist(),*mv[2].tolist()])
        if line==80:
            view["pushes"]=len(d["actions"])
        if line==86:
            view.update(phase="return",progress=1)
        if line in (60,74,76,84):
            view.update(reason=d["reason"],phase="grade")
        if line==95:
            finished=d["_value"]
            if diagnostics:
                finished.update(masks=masks,controls=controls)
            view.update(done=True,phase="grade",reason=finished["reason"],success=finished["success"],
                hold=finished["hold"],dx=finished["mm"],da=finished["deg"],pushes=finished["pushes"])
        return line in (56,68,69,86,95)
    if name=="Sensor.render":
        if line==52:
            view.update(phase="noise",bias=d["self"].bias.tolist())
        return line in (52,56)
    if name=="level":
        view["phase"]="level"
        if line==35:
            view["plane"]=[float(d[k]) for k in ("b","sx","sy")]
        return line==35
    if name=="estimate":
        if kind=="enter":
            view.update(phase="image",fits=[],fit=[],glyph=None)
        if line==41:
            mask_record(d)
            view.update(phase="mask",on=int(d["mask"].sum()))
        if line==68:
            view.update(glyph=d["i"],phase="fit",match=None,fit=[],residual=None)
            fits.clear()
        if line==74:
            n=len(d["matches"])
            if tick_stride==1 or n in (15,30,45,60):
                best=max(d["matches"],key=lambda pair:pair[0])
                view.update(match=[n,*best[1].tolist()],score=float(best[0]))
            return n==30
        if line==77:
            view.update(residual=float(d["residual"]),fit=list(fits),match=[60,*d["pos"].tolist()])
        if line==80:
            view["fits"]=[p.tolist() for p in d["out"]]
        return line in (41,77,80)
    if name=="Policy.decide":
        view.update(phase="rank",glyph=None,match=None)
    if name=="Policy.choose":
        if kind=="enter":
            view.update(phase="rank",escape=d["escape"],order=[],candidate=None,checked=0,
                        gain=.1,best=None,passed=0)
        if line==63:
            view.update(glyph=d["i"],order=[],candidate=None,target=None,checked=0,passed=0,
                        rows=len(d["t"]))
        if line in (64,71,73):
            view["target"]=d["target"].tolist()
        if line==82:
            view.update(order=d["order"][:5].tolist(),
                        preview=d["pins"][d["order"][:5]].tolist(),
                        scores=d["gain"][d["order"][:5]].tolist(),base=float(d["base"]))
        if line==87:
            view.update(checked=view["checked"]+len(d["idx"]),passed=int(d["valid"].size))
        if line==91:
            j=int(d["j"])
            view.update(best=[d["i"],*d["pins"][j].reshape(-1).tolist()],gain=float(d["best"]),
                        trajectory=d["est"][j].tolist(),candidate=j)
        return line in (71,73,82,91) or (kind=="enter" and d["escape"])
    if name=="clear":
        if line in (29,34,39,40):
            view["unblocked"]=int(d["ok"].sum())
    if name=="stroke":
        view.update(phase="stroke",glyph=view["move"][0])
        if line in (54,55):
            view["segments"]=[len(a) for a in d["path"]]
        if line==58:
            view["peak"]=float(abs(d["vel"]).max())
        return line==58
    if name=="ik":
        if kind=="enter":
            view.update(phase="ik",points=len(np.atleast_2d(d["points"])))
        if line==35:
            view["qEnd"]=d["q"][-1].tolist()
        return line==35
    if name=="Sim.run":
        if kind=="enter":
            ctrl=d["ctrl"]
            view.update(phase="hold" if d["hold"] else "motion",n=len(ctrl),k=0,progress=0)
            if diagnostics:
                controls.append(dict(n=len(ctrl),digest=hashlib.sha256(ctrl.tobytes()).hexdigest(),
                    first=ctrl[0].tolist(),mid=ctrl[len(ctrl)//2].tolist(),last=ctrl[-1].tolist()))
        if kind=="tick":
            k=d["k"]
            seg=np.cumsum(view.get("segments",[]))
            view.update(k=k+1,progress=(k+1)/len(d["ctrl"]),
                segment=int(np.searchsorted(seg,k,side="right")),command=d["xyz"][k].tolist())
            return True
        if line==191:
            view.update(hold=env.hold,stable=bool(d["stable"]),phase="grade")
            return True
    return False

def short(value):
    if isinstance(value,np.ndarray):
        if value.ndim==0:
            return short(value.item())
        q=value.reshape(-1)
        desc="×".join(map(str,value.shape))
        if value.size and value.dtype.kind in "iufb":
            desc+=" ["+", ".join(short(v) for v in q[:min(4,value.size)])+("…" if value.size>4 else "")+"]"
        return desc
    if isinstance(value,(tuple,list)):
        if len(value)<=3:
            return "("+", ".join(short(v)[:48] for v in value)+")"
        return f"{type(value).__name__}[{len(value)}]"
    if isinstance(value,dict):
        return "{" + ", ".join(list(value)[:4])+"}"
    if isinstance(value,(np.floating,float)):
        return f"{value:.5g}"
    if value is None or isinstance(value,(np.integer,int,bool,str,np.bool_)):
        return str(value)[:48]
    return type(value).__name__

def describe(line,kind,name,d):
    if kind=="test":
        return str(d["_condition"])
    if kind=="tick":
        return f"step = {env.step}    ncon = {env.d.ncon}    t = {env.d.time:.4f}"
    if kind=="match":
        return f"{len(d['matches'])} / 60    value = {d['value']:.3f}"
    if kind=="return":
        return "↳ "+short(d["_value"])[:180]
    keys=seen.get((name,line),())
    return "   ".join(key+" = "+short(d[key]) for key in keys if key in d)[:220]

def snapshot(frames,line,kind,d):
    chain=[[file,name,f.f_lineno] for file,name,f in frames]
    chain[-1][2]=line
    actual=env.poses()
    err=letters.errors(actual)
    status=dict(view,stack=chain,event=kind,serial=events,
        values=describe(line,kind,chain[-1][1],d),history=list(recent),
        condition=d["_condition"] if kind=="test" else None,
        ticks=env.step,time=float(env.d.time),contacts=env.contacts,ncon=env.d.ncon,
        pen=float(env.max_pen),tcp=(env.d.site_xpos[0]*1000).tolist(),
        actual=actual.tolist(),mx=[float(a.max()) for a in err])
    return json.dumps(status,allow_nan=False,separators=(",",":"))

def advance(mode, stride=24):
    global tick_stride,events
    tick_stride=1 if mode=="step" else max(2,int(stride))
    until=time.perf_counter()+.19
    while True:
        line,kind=next(driver)
        events+=1
        frames=list(stackframes())
        path,name,frame=frames[-1]
        d=frame.f_locals
        landmark=wanted(name,line,kind,d)
        if kind=="test" or kind=="return" and name not in ("clearance","cost") or kind=="match" and len(d["matches"])==60:
            recent.append([path,name,line,kind,describe(line,kind,name,d)])
        if (mode=="step" or finished is not None or
            mode=="auto" and landmark or
            mode=="push" and name=="loop" and line==86 or
            time.perf_counter()>=until):
            return snapshot(frames,line,kind,d)

def report():
    return json.dumps(finished,allow_nan=False,separators=(",",":"))
