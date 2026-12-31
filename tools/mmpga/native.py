
"""Rebuild the two high-level routes and independent CPU evidence from a checked checkout.

Run with a local pinned upstream checkout. No external pickle is read, no frames or
control sequences are included in the published plans. JOBS=1's first two attempts
are run sequentially in-process, without its wall-clock timeout or result IPC.
"""
import argparse, hashlib, json, math, os, platform, sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
SHA = "5ab57a37461845c04f8f3c87f26457f51fcfa64a"
OBJ = "headphones"
TARGET = [-1.14, -.14, .714]

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def convert(x):
    if hasattr(x, "tolist"): return x.tolist()
    raise TypeError(repr(x))

def dumps(x):
    return json.dumps(x, separators=(",", ":"), allow_nan=False, default=convert)

def checked(root):
    hashes = json.loads((HERE / "hashes.json").read_text())
    for name, ref in hashes.items():
        p = root / name
        if p.is_symlink() or digest(p) != ref: raise ValueError("Differing source: " + name)

def near_path(r, path):
    # Preserve the planner's sampled clearance close to its waypoints only.
    cells = {}
    for x, y, _ in path:
        row, col = r.cell(x, y)
        for i in range(max(0, row-4), min(row+5, r.clear.shape[0])):
            for j in range(max(0, col-4), min(col+5, r.clear.shape[1])):
                cells[i*10000+j] = float(r.clear[i, j])
    # A larger clearance cannot change the .55 m/s speed cap. Store once per value.
    regions = {}
    for k, v in sorted(cells.items()):
        regions.setdefault(min(.6, v), []).append(k)
    return [[v, p] for v, p in regions.items()]

def command(r, stack):
    loop = stack[0]
    trace = [x.f_code.co_name for x in stack]
    methods = {x.f_code.co_name:x for x in stack}
    name = trace[0]
    args = loop.f_locals
    caller = loop.f_back.f_locals
    op = dict(op=name, path="/".join(reversed(trace)))
    if name == "follow":
        assert not r.tray and r.speed == .55
        op.update(P=args["P"], room=near_path(r, args["P"]), most=args["most"], least=args["least"])
        if "take" in methods: op.update(lift=r.goal["lift"])
    elif name == "settle":
        parent = trace[1]
        if parent == "send":
            assert caller["s"] == "left"
            op.update(op="send", q=caller["q"], slow=caller["slow"])
            if "place" in methods and methods["place"].f_lineno == 2024: op["until"] = "stands"
        elif parent == "grip":
            assert caller["s"] == "left" and r.kind["left"] == 0
            if "let" in methods: op.update(op="let")
            elif caller["press"]:
                op.update(op="grip", width=0, aim=methods["take"].f_locals["p"])
            else: op.update(op="grip", width=caller["width"])
        elif parent in ("take", "leave"):
            op.update(most=args["most"])
            if parent == "leave":
                f = methods["leave"].f_locals
                op.update(lift=r.goal["lift"], speed=r.rates["lift"], creep=f["where"](f["w"]))
        else: raise ValueError(trace)
    elif name == "run":
        op.update(seconds=args["secs"])
        p = trace[1] if len(trace)>1 else ""
        if p == "grip": op.update(check="press")
        if p == "take": op.update(check="grasp")
        if p == "place" and args["secs"] == .2:
            op.update(check="support")
            assert list(caller["S"][caller["n"]]) == TARGET
        if not p: op.update(check="placement")
    elif name == "creep":
        op.update(target=[args["x"],args["y"],args["a"]], fast=args["fast"], most=args["most"])
    elif name == "back": op.update(far=args["far"])
    elif name != "stop": raise ValueError(trace)
    assert not r.heavy and r.kind["left"]==r.kind["right"]==0 and not r.sucked and not r.tray
    return op

class Capture:
    def __init__(self, r, original, root, fp):
        self.original, self.root, self.fp = original, str(root), fp
        self.op, self.stats = [], []
        self.last = None
        self.hp, self.b = r.body(OBJ), r.base
        self.contact = 0
        self.distance = 0.
        self.maxHeight = -9.
        self.start = r.d.time
        self.lastpos = r.d.qpos[r.free:r.free+2].copy()
        self.q = r.free
        self.site = r.hands["left"].sites[0]
        self.ix = r.m.body_geomadr[self.hp]

    def state(self, r):
        d = r.d
        return dict(n=round(d.time/.002), at=r.at(), hand=r.hand("left")[0], gap=r.fingers("left"),
                    object=d.xpos[self.hp].copy(), contact=r.has("left",OBJ), support=r.stands(OBJ),
                    lean=math.hypot(*r.lean()), ncon=d.ncon)

    def step(self, r, *args, **kwargs):
        f = sys._getframe(1)
        if f is not self.last:
            self.last = f
            stack = []
            while f and f.f_code.co_filename.startswith(self.root):
                stack.append(f); f=f.f_back
            c = command(r, stack)
            self.op.append(c)
            self.stats.append(self.state(r))
            if c.get("check")=="support":
                self.met=self.stats[-1]["support"]
                self.stats[-1]["sensor"]=stack[1].f_locals["met"]
            if c.get("check")=="placement":
                o = r.points(OBJ)
                self.score = dict(xy=(o.max(0)[:2]+o.min(0)[:2])*.5, bottom=o[:,2].min(),
                                  upright=(r.d.xmat[self.hp].reshape(3,3)@r.lain[OBJ][0].T)[2,2])
        self.original(r,*args,**kwargs)
        d=r.d
        p=d.qpos[self.q:self.q+2]
        self.distance+=math.hypot(*(p-self.lastpos))
        self.lastpos[:]=p
        self.maxHeight=max(self.maxHeight,d.xpos[self.hp,2])
        if self.fp:
            # Local-only, high precision independent values for cross-engine audit.
            self.fp.write(d.qpos[self.q:].tobytes())
            self.fp.write(d.ctrl.tobytes())
            self.fp.write(d.xpos[self.hp].tobytes())
            self.fp.write(d.site_xpos[self.site].tobytes())

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--all-steps", action="store_true")
    a=parser.parse_args(); root=a.root.resolve(); out=a.out.resolve()
    if out.is_relative_to(root): raise ValueError("Choose a separate output directory")
    checked(root)
    out.mkdir(parents=True,exist_ok=True)
    import numpy as np, mujoco, scipy, skimage, numba
    sys.path.insert(0, str(root))
    import tries, moves, robot, hand
    from tries import Copy, START
    inputs = Copy(at=START)
    snap = tries.state(inputs)   # an in-memory copy of this one verified world only
    m = inputs.m
    info = dict(sha=SHA, repo="york1to/mmpga", target=TARGET, start=START,
                x0=inputs.x0, y0=inputs.y0,
                motors=inputs.own[1], maxForce=robot.own_weight.most[0],
                leftSite=inputs.hands["left"].sites[0],
                lanes=robot.POSES["Tucked"], open=hand.OPEN, stiff=hand.STIFF,
                cases=[])
    evidence = dict(sha=SHA, python=platform.python_version(), platform=platform.system()+" "+platform.machine(),
                    versions={p.__name__:p.__version__ for p in (np,mujoco,scipy,skimage,numba)},
                    dimensions=dict(nq=m.nq,nv=m.nv,nbody=m.nbody,ngeom=m.ngeom,nu=m.nu,root=inputs.free,
                                    nState=m.nq-inputs.free+m.nu+6,dt=m.opt.timestep),
                    initial=inputs.at(), cases=[])
    print(dumps({k:v for k,v in info.items() if k!="cases"}))
    r = Copy(at=START)
    for k in range(2):
        tries.enter(r, snap); r.chance=0; r.seen=[]; r.told={}
        was = r.d.xpos.copy(),r.d.xmat.copy()
        f=(out/f"local-{k}.f64").open("wb") if a.all_steps else None
        recording = Capture(r, Copy.step, root, f)
        from types import MethodType
        r.step = MethodType(recording.step,r)
        try:
            if k: assert r.go_to(START[:2],START[2])["ok"]
            why, own=moves.put(r, 0, OBJ, TARGET)
            r.tuck();r.run(.5)
        finally:
            del r.step
            if f:f.close()
        upset=tries.upset(r,was,own|{*r.aside})
        if not why and math.hypot(*r.lean())>.08:why="it doesn't stand straight after"
        if not why and upset:why="it knocks something"
        recording.stats.append(recording.state(r))
        steps=round((r.d.time-recording.start)/.002)
        result=dict(steps=steps, support=recording.met, score=recording.score, disturbance=len(upset),
                    distance=recording.distance, maxHeight=recording.maxHeight, reason=why, ok=why is None)
        print(k,len(recording.op),dumps(result),flush=True)
        info["cases"].append(recording.op)
        evidence["cases"].append({**result,"boundaries":recording.stats})
        (out/"plans.json").write_text(dumps(info)+"\n")
        (out/"native.json").write_text(dumps(evidence)+"\n")
        recording.last=None
    assert [r["ok"] for r in evidence["cases"]]==[False,True], "Original counterexample not reproduced"

if __name__=="__main__":
    main()
