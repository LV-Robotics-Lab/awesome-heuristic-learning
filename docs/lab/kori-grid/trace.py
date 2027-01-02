"""Pause the original evaluation loop at observed statements without modifying its decisions."""
import base64
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path
from types import ModuleType
from functools import wraps

if sys.platform == "emscripten":
    # Headless, single-environment execution. No window or parallel-vector API is called.
    for unused in ["pygame", "pygame.freetype", "gymnasium.vector.async_vector_env"]:
        sys.modules[unused] = ModuleType(unused)
    sys.modules[unused].AsyncVectorEnv = None
import gymnasium as gym
import minigrid
import numpy as np

stack = ["play"]
ops = []
calls = Counter()
episode = None
source = Path("source")
series = None

def plain(n):
    if isinstance(n, np.generic):
        return n.item()
    raise TypeError(type(n))

def b64(data):
    return base64.b64encode(data).decode("ascii")

def material(tile):
    return list(map(int, tile.encode())) if tile else [1, 0, 0]

def project(p):
    return int(p.real) + ox + width * (int(p.imag) + oy)

def tap(pos, **data):
    ops.append(dict(pos=pos, owner=" › ".join(stack),
                    calls=[dict(path=p,n=n) for p,n in calls.items()], **data))
    calls.clear()

def mapped(bot):
    if bot.visible:
        # Aggregate only the writes that ran on L34, at the end of their two loops.
        tap(34, visible=list(map(project,bot.visible)), total=len(bot.world),
            memory=[(project(p),*bot.world[p]) for p in bot.visible])

def sketch(path):
    # Turn the chosen action queue into an overlay. The path is never fed back.
    i, d = scene.agent_pos[0]+scene.width*scene.agent_pos[1], scene.agent_dir
    trail = [int(i)]
    for act in path:
        if act in (0,1):
            d = (d+(1 if act else -1))%4
        if act==2:
            i += [1,width,-1,-width][d]
            trail.append(int(i))
    target = int(i + [1,width,-1,-width][d])
    if path and path[-1]==2:
        target = int(i)
    return trail, target

def plan(bot):
    path = list(bot.steps)
    trail, target = sketch(path)
    tap(52, label=bot.label if path else "", path=path, trail=trail,
        target=target if path else -1, plans=bot.plan_count)

def emit():
    global ops
    batch, ops = ops, []
    return batch

def point(a, index, mark):
    at = a.splitlines(True)
    ind = len(at[index-1])-len(at[index-1].lstrip())
    at[index-1] += " "*ind + mark + "\n"
    return "".join(at)

def install(name,path,changes):
    raw = (source/path).read_text()
    for i,prefix,mark in sorted(changes,reverse=True):
        local = raw.splitlines()[i-1].strip()
        assert local.startswith(prefix), (name,i,local)
        raw = point(raw,i,mark)
    # Inner functions do real work as well. Keep the count of each path between stops.
    raw = "".join((line[:len(line)-len(line.lstrip())]+"@recorded\n" if line.startswith("        ")
                  and line.lstrip().startswith("def ") else "")+line for line in raw.splitlines(True))
    f = ModuleType(name)
    f.recorded = recorded
    f.__file__ = str((source/path).resolve())
    for obj in (mapped,plan,tap,emit):
        setattr(f,obj.__name__,obj)
    sys.modules[name] = f
    exec(compile(raw,f.__file__,"exec"),f.__dict__)
    return f

def recorded(original):
    @wraps(original)
    def method(*args,**kwargs):
        stack.append(original.__name__ if '<locals>' in original.__qualname__ else original.__qualname__)
        calls[" › ".join(stack)] += 1
        try:
            return original(*args,**kwargs)
        finally:
            stack.pop()
    return method

def wrap(cls,name):
    setattr(cls,name,recorded(getattr(cls,name)))

def setup():
    global maze, english
    explorer = install("explore","minigrid/explore.py",[
        (21,"self.face =", "tap(21, heading=int(o['direction']))"),
        (22,"self.bag =", "tap(22, bag=self.bag)"),
        (41,"self.mission =", "mapped(self)"),
        (52,"self.steps =", "plan(self)"),
        (55,"action =", "tap(55,action=int(action),left=len(self.steps))"),
        (75,"r = self.routes", "tap(75,reach=len(r))"),
        (129,"_, _, path", "tap(129,decision=self.label,options=len(choices),cost=min(choices)[0])"),
        (133,"self.label", "tap(133,decision=self.label)"),
    ])
    reader=install("baby","babyai/baby.py",[
        (48,"self.jobs =", "tap(248,jobs=self.jobs[:])"),
        (52,"self.jobs.pop", "tap(252,jobs=self.jobs[:])"),
        (94,"r = self.routes", "tap(294,reach=len(r))"),
        (98,"matched =", "tap(298,matches=len(matched))"),
        (101,"self.label =", "tap(301,decision=label)")
    ])
    for cls,names in [(explorer.Explorer,("observe","routes","plan","move")),
                      (reader.Reader,("observe","plan","move","matches")),
                      (reader,("parse","describe"))]:
        for name in names:
            wrap(cls,name)
    maze=install("run","minigrid/run.py",[
        (26,"obs, info", "tap(126,mission=obs['mission'],frame=env.frame(obs))"),
        (41,"visits[sig]", "tap(141,repeat=visits[sig])"),
        (53,"a = bot.move", "tap(153,action=a)"),
        (60,"obs, score", "tap(160,frame=env.frame(obs),action=a,score=score,end=end,out=out)"),
        (61,"step +=", "if not end and not out: yield emit()"),
    ])
    english=install("language","babyai/language.py",[
        (18,"o, _", "tap(418,mission=o['mission'],frame=env.frame(o))"),
        (35,"seen[sig]", "tap(435,repeat=seen[sig])"),
        (47,"a = bot.move", "tap(447,action=a)"),
        (55,"o, reward", "tap(455,frame=env.frame(o),action=a,score=reward,end=end,out=tr)\n        if not end and not tr: yield emit()")
    ])

def update(obs):
    digest.update(bytes([int(obs["direction"])]))
    digest.update(obs["image"].tobytes())

class Monitor:
    def __init__(self,env):
        self.env=env
        self.spec=env.spec
        self.tape=bytearray()
    def reset(self,*,seed):
        global scene,ox,oy,width
        calls["play › env.reset"] += 1
        o,info=self.env.reset(seed=seed)
        scene=self.env.unwrapped
        ox,oy=map(int,scene.agent_pos)
        width=int(scene.width)
        digest.update(o["mission"].encode("utf-8"))
        update(o)
        return o,info
    def step(self,a):
        calls["play › env.step"] += 1
        self.tape.append(a)
        result=self.env.step(a)
        digest.update(bytes([a]))
        update(result[0])
        return result
    def frame(self,obs):
        # Ground truth is a spectator layer. The policy receives only the original obs.
        board = scene.grid.encode().transpose(1,0,2).tobytes()
        digest.update(board)
        return dict(board=b64(board),w=width,h=int(scene.height),x=int(scene.agent_pos[0]),
                    y=int(scene.agent_pos[1]),dir=int(scene.agent_dir),bag=material(scene.carrying),
                    image=b64(obs["image"].tobytes()),turn=scene.step_count)
    def __getattr__(self,key):
        return getattr(self.env,key)

def begin(task,seed,version):
    global episode,observed,digest,source_id,seq,series,engine
    calls.clear()
    ops.clear()
    seq=0
    if task!=series:
        if series:
            engine.close()
        series=task
        engine=gym.make(task)
    observed=Monitor(engine)
    digest=hashlib.sha256()
    source_id=476 if task.startswith("BabyAI-") else 194
    episode=(english if source_id==476 else maze).play(observed,int(seed),int(version))

def tick():
    global seq
    seq+=1
    try:
        out=next(episode)
    except StopIteration as done:
        row=done.value
        tap(source_id,win=bool(row["win"]),steps=row["steps"],reward=row["reward"],
            proof=digest.hexdigest(),tape=b64(observed.tape),last=True)
        out=emit()
    for e in out:
        e["cycle"]=seq
    out[-1]["cycleEnd"]=True
    return out

def pull():
    return json.dumps(tick(),default=plain,separators=(",",":"))

def test(task,seed,version):
    begin(task,seed,version)
    while True:
        e=tick()[-1]
        if "last" in e:
            return json.dumps([int(e["win"]),int(e["steps"]),float(e["reward"]),e["proof"],e["tape"]])
