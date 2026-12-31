"""Runtime instrumentation for the published G1 controllers. All time is simulation time."""
import ast
from collections import defaultdict
import hashlib
import inspect
import json
from pathlib import Path
import sys
import types

import numpy as np
import scipy
import scene
# The tab has no persistent MJB. Compile the same authored XML in MuJoCo 3.3.2.
scene.model = scene.build
import policy
import heuristic
import core.v1_record as coffee
import core.record as recorder
import worlds.warehouse.physics as warehouse
import worlds.warehouse.audit as audit
import policies.wbc_balance as balance
import scripts.warehouse_discovery as grip

ROOT = Path("/task")
FILES = {str(p):str(p.relative_to(ROOT)) for p in ROOT.rglob("*.py")}
VERSIONS = dict(python=sys.version.split()[0],numpy=np.__version__,scipy=scipy.__version__,mujoco=mj.__version__)


def dump_json(obj):
    return json.dumps(obj, separators=(",", ":"), allow_nan=False,
                      default=lambda x:x.tolist() if isinstance(x,np.ndarray) else x.item())


def code(fn, cup=False):
    """Suspend in the original loop after each measured sample. Skip only archive I/O."""
    path = fn.__code__.co_filename
    tree = ast.parse(Path(path).read_text(),path)
    f, = [node for node in tree.body if getattr(node,"name","")==fn.__name__]
    loop, = [node for node in f.body if isinstance(node,ast.For)
             and getattr(node.target,"id","")==("tick" if cup else "step")]
    marker=ast.parse("yield locals()").body[0]
    if cup:
        i, = [i for i,node in enumerate(loop.body) if isinstance(node,ast.If)
              and any(isinstance(ch,ast.Break) for ch in node.body)]
        anchor=loop.body[i]
        loop.body.insert(i,marker)
        f.body=[node for node in f.body if not(isinstance(node,ast.Expr)
               and isinstance(node.value,ast.Call)
               and (getattr(node.value.func,"attr",None) in ("savez_compressed","write_text")
                    or getattr(node.value.func,"id",None)=="print"))]
    else:
        anchor=loop.body[-1]
        loop.body.append(marker)
    for n in ast.walk(marker):
        ast.copy_location(n,anchor)
    tree.body=[f]
    scope=fn.__globals__.copy()
    exec(compile(ast.fix_missing_locations(tree),path,"exec"),scope)
    return scope[f.name]


def finish(rec):
    # The full 600 Hz recorder arrays go directly into the original independent judge.
    rows={k:np.asarray(v) for k,v in rec.rows.items()}
    rows["contacts"]=np.asarray(rec.contacts,dtype=float).reshape(-1,11)
    assert len(rows["watch_xpos"])==4380 and np.allclose(np.diff(rows["time"]),1/60)
    assert np.isfinite(rows["qpos"]).all() and np.isfinite(rows["contacts"]).all()
    return audit.audit_trial(rows,rec.meta)


recorder.Recorder.finish=finish
CUP=code(coffee.run,True)
CART=code(warehouse.run)
LOAD=code(grip.candidate)


def show(x):
    if isinstance(x,np.ndarray):
        if not x.size:return "[]"
        head=", ".join(f"{v:.5g}" for v in x.flat[:4])
        return "["+head+(", …" if x.size>4 else "")+"]"
    if isinstance(x,(float,np.floating)):return f"{x:.6g}"
    if isinstance(x,(int,str,bool,np.integer,np.bool_)):return str(x)[:64]
    if isinstance(x,tuple) and x and isinstance(x[0],np.ndarray):
        return " · ".join(show(a) for a in x[:2])
    if isinstance(x,dict) and "seat" in x:return "seat = "+show(x["seat"])
    return ""


class Trace:
    """Record only frames that actually entered a verified source module."""
    def __init__(self):
        self.calls=[]
        self.frames={}
    def event(self,frame,event,arg):
        co=frame.f_code
        if event=="call":
            file=FILES.get(co.co_filename)
            if not file or co.co_name.startswith("<"):return None
            # Archive I/O and geometry constructors are part of setup, not control.
            if file in ("worlds/warehouse/stage.py","core/robot.py","core/v1_scene.py"):
                return None
            if co.co_name in ("encode","dump","sha","build_mjcf","model","add_item","shape","vec","ring","body","part"):
                return None
            if len(self.calls)>=120:return None
            parent=self.frames.get(frame.f_back,-1)
            f=frame.f_locals
            values=[]
            for k in co.co_varnames[:co.co_argcount]:
                if k in ("self","path","folder","m","d","out","meta","a","world","rec"):continue
                v=show(f.get(k))
                if v:values.append(k+"="+v)
            event_data=dict(file=file,fn=co.co_qualname,parent=parent,start=co.co_firstlineno,
                            args=" · ".join(values),lines=[],out="")
            self.frames[frame]=len(self.calls)
            self.calls.append(event_data)
            return self.event
        n=self.frames.get(frame)
        if n is None:return None
        row=self.calls[n]
        if event=="line":
            line=frame.f_lineno
            if line not in row["lines"]:row["lines"].append(line)
        if event=="return":
            row["out"]=show(arg)
            if co.co_name in ("solve","servo","act","target","arms_ik","sense","run","candidate","audit_trial","controller"):
                loc=frame.f_locals
                pairs=[]
                for k in ("tick","t","s","u","f","close","p","target","delta","normal","vertical","zmp","width","dq","step","verified","start","standing","landed","margin"):
                    if k in loc:
                        value=show(loc[k])
                        if value:pairs.append([k,value])
                row["values"]=pairs
            self.frames.pop(frame,None)
        return self.event


class Trial:
    def __init__(self,mode,seed):
        self.mode,self.seed=mode,int(seed)
        self.cup=mode in ("original","seated","gentle")
        self.stop=336 if self.cup else 4379
        self.index=-1
        self.peak=self.n_gaps=self.overlap=self.air=self.opposed=0
        self.first=self.first_gap=self.edge=self.edge_mm=None
        self.current_step=None
        self.previous=None
        self.state_hist=[]
        self.ctrl_hist=[]
        self.final=None
        self.trace=[]
        self.it=None
        self.start=True
        self.gap_indices=[]
        self.probes=[]
    def launch(self):
        if self.cup:
            config=heuristic.controller(self.mode)
            self.it=CUP("/data/run",seed=self.seed,moving=self.seed%2==0,cfg=config)
        elif self.mode=="tactile":
            self.it=CART("/data/run",self.seed,"tactile")
        elif self.mode=="load_grip":
            self.it=LOAD("/data/run",self.seed)
        else:raise ValueError(self.mode)
    def sample_cup(self,f):
        m,d=f["m"],f["d"]
        x=f["x"]
        c=d.contact
        body=m.geom_bodyid[c.geom]
        item=f["item"]
        where=(body==item).any(axis=1)
        other=np.where(body[:,0]==item,body[:,1],body[:,0])
        destination=other==m.body("dest").id
        hand=(f["finger"][other]>0)|(other==f["ik"].w)
        force=c.force[:,0].astype(np.float32)
        desk=force[where & destination].sum(dtype=float)
        palm=force[where & hand].sum(dtype=float)
        self.peak=max(self.peak,desk)
        self.overlap+=int(palm>1e-5 and desk>1e-5)
        self.air+=int(len(f["digits"]) and desk>0)>0
        gap=f["lifted"] and not f["released"] and not f["hand"] and not f["dest"]
        if gap:
            self.gap_indices.append(self.index)
        if self.previous and self.previous["digits"] and not f["digits"] and self.previous["phase"]=="Place" and self.edge is None:
            self.edge=self.index-1
            self.edge_mm=self.previous["height"]
        hit=where & (destination | hand | (other==m.body("source").id)) & (force>1e-5)
        rows=np.concatenate([c.pos[hit],force[hit,None]],axis=1)
        p=f["plan"]
        sample=dict(frame=self.index,time=f["t"],phase=p.mode,desk=desk,palm=palm,
                    digits=len(f["digits"]),height=(float(x[2])-.8)*1000,angle=f["angle"],
                    peak=self.peak,overlap=self.overlap,spills=len(f["lost"]),early=f["early"],
                    released=f["released"],retouch=f["retouch"],stable=f["stable"],gap=bool(gap),
                    gaps=len(self.gap_indices),edge=self.edge,edgeMM=self.edge_mm,
                    holder=bool(f["held"]),xyz=x.copy(),wrist=f["w"].copy(),goal=f["p"].copy(),
                    finger=f["f"].copy(),contacts=rows[:24],seat=p.cfg["seat"]*1000,
                    delay=p.delay,rel=p.rel*1000,motion=p.motion*1000,releaseTime=p.release)
        self.previous=dict(phase=sample["phase"],digits=sample["digits"],height=sample["height"])
        return sample

    def sample_carton(self,f,visible):
        m,d,c=f['m'],f['d'],f['controller']
        extra=getattr(c,'extra',0.)
        if extra>0 and self.first is None:self.first=self.index
        prev=self.prev_load
        self.prev_load=c.load.copy()
        if self.index==0:
            names=f['rec'].meta['body_names']
            self.hand_ids=[np.array([i for i,n in enumerate(names)
                if n.startswith(s+'_hand_') or n==s+'_wrist_yaw_link']) for s in ('left','right')]
            self.obj=m.body('box').id
            self.geoms=tuple(m.geom(k).id for k in ('cardboard','bay','deck'))
            self.origin=d.xpos[self.obj].copy()
        h,bay,deck=self.geoms
        ct=d.contact
        mask=(ct.geom==h).any(1)
        pair=ct.geom[mask]
        other=np.where(pair[:,0]==h,pair[:,1],pair[:,0])
        co=ct.pos[mask]
        norm=ct.frame[mask]*np.where(pair[:,0]==h,-1.,1.)[:,None]
        force=ct.force[mask,0]
        load=force[(other==bay)&(norm[:,2]>.9)].sum()
        rest=force[(other==deck)&(norm[:,2]>.9)].sum()
        R=d.xmat[self.obj].reshape(3,3)
        y=(co-d.xpos[self.obj])@R[:,1]
        inward=norm@R[:,1]
        hands=np.array([force[np.isin(m.geom_bodyid[other],ids)&(inward*s<-.9)&
                          (y*s>m.geom_size[h,1]-.003)].sum() for ids,s in zip(self.hand_ids,(1,-1))])
        gap=load+rest<.1 and hands.min()<.1
        if gap:self.gap_indices.append(self.index)
        height=float(1000*(d.xpos[self.obj,2]-self.origin[2]))
        if load+rest<.1 and hands.min()>1 and height>100:self.opposed+=1
        if not visible:return
        normal=c.squeeze*(29+c.trim+extra)
        return dict(frame=self.index,time=d.time,phase=c.phase,desk=load,source=rest,
                    palm=hands.sum(),hands=hands,contacts=np.column_stack([co,force])[force>1.e-5][:40],
                    xyz=d.xpos[self.obj].copy(),wrist=d.xpos[c.wrists].copy(),
                    goal=c.k.xpos[c.wrists].copy(),load=c.load.copy(),previous=prev,
                    press=c.press.copy(),normal=normal,delta=extra,squeeze=c.squeeze,
                    measured=c.measured,trim=c.trim,gap=bool(gap),gaps=len(self.gap_indices),
                    first=self.first,height=height,opposed=self.opposed,
                    angle=float(np.rad2deg(np.arccos(np.clip(R[2,2],-1,1)))))
    def advance(self,n,trace=True):
        end=min(self.stop,self.index+int(n))
        if end<=self.index:return
        if self.it is None:self.prev_load=np.zeros(2)
        probe=Trace()
        try:
            if self.it is None:
                if trace:sys.settrace(probe.event)
                self.launch()
                sys.settrace(None)
            while self.index<end:
                self.index+=1
                show_step=self.index==end
                if show_step and trace:sys.settrace(probe.event)
                f=next(self.it)
                sys.settrace(None)
                d=f['d']
                if self.cup or self.index%10==0:
                    self.state_hist.append(d.qpos.copy())
                    self.ctrl_hist.append(d.ctrl.copy())
                sample=self.sample_cup(f) if self.cup else self.sample_carton(f,show_step)
                if show_step:
                    self.current_step=sample
                    self.controls=d.ctrl.copy()
                    self.torque=d.actuator_force.copy()
                    if not self.cup:self.sensors=d.sensordata.copy()
                if self.index==self.stop:
                    if trace:sys.settrace(probe.event)
                    try:
                        next(self.it)
                        raise RuntimeError("unexpected extra integration")
                    except StopIteration as final:
                        sys.settrace(None)
                        result=final.value
                    if self.cup:
                        self.final=dict(verified=bool(result['verified']),clean=bool(result['clean_transfer']),
                          loss=bool(result['early_loss']),retouch=bool(result['retouch']),
                          peak=round(float(self.peak),3),tilt=float(result['peak_tilt_deg']),
                          spills=int(result['beads_spilled']),lift=float(result['peak_mm']),
                          overlap=bool(self.air),double=int(self.overlap),gapMM=self.edge_mm)
                    else:
                        self.final=dict(verified=bool(result['verified']),standing=bool(result['standing']),
                            gaps=int(result['unsupported_steps']),lift=float(result['lift_mm']),
                            margin=float(result['final_margin_mm']),shelf=bool(result['released_on_shelf']),
                            free=bool(result['unassisted']),opposed=int(result['opposing_lift_steps']),
                            mass=float(result['mass_kg']),first=self.first)
                        assert len(self.gap_indices)==self.final['gaps']
                    self.final.update(controls=hashlib.sha256(np.asarray(self.ctrl_hist).tobytes()).hexdigest(),
                        qpos=hashlib.sha256(np.asarray(self.state_hist).tobytes()).hexdigest(),
                        samples=len(self.state_hist),gapIndices=self.gap_indices)
        finally:
            sys.settrace(None)
            self.trace=probe.calls
            probe.frames.clear()
    def telemetry(self):
        return dump_json(dict(**self.current_step,mode=self.mode,seed=self.seed,trace=self.trace,
                     gapIndices=self.gap_indices,stop=self.stop,final=self.final))
    def history(self,key):
        return np.asarray(self.state_hist if key=='q' else self.ctrl_hist).ravel()
