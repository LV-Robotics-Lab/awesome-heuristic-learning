"""Cooperative stops in the verified controller. No precomputed references."""
import ast
import functools
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
import scipy
import full_record as fr
import full_station as station_module

if 'Ledger' not in globals():
    from metrics import Ledger

SRC = Path(fr.__file__).parent
COMMANDS = json.loads((SRC.parent / 'inputs/commands.json').read_bytes())
assert len(COMMANDS)==19 and fr.END==22008
_tap = None

def _calls():
    # Record actual caller locations and multiplicities in the planner. Wrap
    # references imported via 'from ... import *' as well as module attributes.
    targets = set(('plan program prepare reach left_grip foam_grip close fingers basis command '
                   'motion level timing init_full station_model attach build physics concatenate '
                   'park hold pause gains').split())
    modules = [m for m in list(sys.modules.values())
               if getattr(m, '__file__', None) and str(m.__file__).startswith(str(SRC)+'/')]
    wrapped = {}
    def decorate(f):
        @functools.wraps(f)
        def record(*args, **kw):
            caller = sys._getframe(1)
            key=(Path(caller.f_code.co_filename).stem, caller.f_code.co_name, caller.f_lineno,
                 f.__module__, f.__name__, f.__code__.co_firstlineno)
            bucket = _tap.pending if f.__name__!='gains' else _tap.calls
            bucket[key] = bucket.get(key,0)+1
            result=f(*args,**kw)
            if f.__name__=='reach':
                _tap.ik.append((args[2],float(result[1])))
            return result
        return record
    for module in modules:
        for key in set(vars(module)) & targets:
            f=getattr(module,key)
            if not callable(f) or not hasattr(f,"__code__") or not f.__code__.co_filename.startswith(str(SRC)+"/"):
                continue
            if f not in wrapped:wrapped[f]=decorate(f)
            setattr(module,key,wrapped[f])

def _function(module,name):
    tree = ast.parse(Path(module.__file__).read_text())
    return next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name==name)

def _inject(nodes, source):
    nodes.extend(ast.parse(source).body)

def _motor(body):
    out=[]
    for n in body:
        line=n.lineno
        if isinstance(n,ast.If):
            assert line in (129,134,143) and not n.orelse
            # Preserve short-circuit evaluation and evaluate each test once.
            temp=f"_test{line}"
            out.append(ast.Assign([ast.Name(temp,ast.Store())],n.test))
            _inject(out,f"if _tap.trace:\n _tap.guard({line},{temp})\n if _tap.single:yield None")
            n.test=ast.Name(temp,ast.Load())
            n.body=_motor(n.body)
            if line in (129,134):
                name='brake' if line==129 else 'force'
                n.body=ast.parse(f"_tap.counts['{name}']+=1").body+n.body
            out.append(n)
            continue
        if line==126:_inject(out,"_tap.before(d,i,locals())")
        if line==147:
            _inject(out,"if _tap.trace:_tap.mark(147,locals())")
            out.append(n)
            continue
        out.append(n)
        if line==142:_inject(out,"_tap.after(d)")
        _inject(out,f"if _tap.trace:\n _tap.mark({line},locals())\n if _tap.single:yield None")
    return out

def _compile(node,module,extra):
    scope=dict(vars(module),**extra)
    exec(compile(ast.fix_missing_locations(ast.Module([node],[])),module.__file__,"exec"),scope)
    return scope[node.name],scope

def _program():
    motor=_function(station_module,'robotstep')
    loop=motor.body[-1]
    assert isinstance(loop,ast.For) and loop.lineno==125 and loop.body[-1].lineno==147
    loop.body=_motor(loop.body)
    step,sm=_compile(motor,station_module,{})
    drive=_function(fr,'integrate')
    # Drop the archival q/v/U allocations, progress prints and file output.
    # Their inputs are streamed to hashes. All state and control math,
    # interventions, limits, planner and cycle lengths stay in the original.
    drive.body=[n for n in drive.body if n.lineno not in (29,30,59,61,64)]
    outer=next(n for n in drive.body if n.lineno==39)
    inner=next(n for n in outer.body if n.lineno==50)
    assert inner.body[-1].lineno==54
    drive.body[drive.body.index(outer):drive.body.index(outer)]=ast.parse(
        "_tap.initialize(m,d)\nyield 0").body
    outer.body=[n for n in outer.body if n.lineno<50]
    _inject(outer.body,"_tap.stage(j,piece,off)\nif _tap.show_plans:yield 0")
    inc=inner.body[-1]
    inner.body=ast.parse("if i is None:\n yield 0\n continue").body+[inc]
    _inject(inner.body,"if off>=_tap.target and off<_tap.end:yield 0")
    outer.body.append(inner)
    driver,sd=_compile(drive,fr,{"robotstep":step})
    return driver,sm,sd

_calls()
_drive,_motor_globals,_drive_globals=_program()

class Trial:
    def __init__(self,mode):
        global _tap
        if mode not in ("both","left","right","raised"):
            raise ValueError(mode)
        _tap=self
        _motor_globals['_tap']=_drive_globals['_tap']=self
        self.mode=mode
        self.n=0
        self.pending={}
        self.calls={}
        self.ik=[]
        self.errors=[]
        self.steps=0
        self.done=False
        self.end=fr.END if mode=='both' else round(fr.PRE/fr.DT)+round(fr.timing(0)[0]/fr.DT)
        self.pending.clear()
        self.versions=dict(numpy=np.__version__,scipy=scipy.__version__,python=sys.version.split()[0])
        self.sha={k:hashlib.sha256() for k in ('qpos','qvel','torques')}
        self.motor=_drive(None,COMMANDS if mode=='both' else COMMANDS[:1],mode)
        self.show_plans=True
        self.notifications=[]
        self.counts=dict(force=0,brake=0)
        next(self.motor)
        self.checkpoint=None

    def initialize(self,m,d):
        self.m,self.d=m,d
        self.ledger=Ledger(m,d,fr)
        self.sha['qpos'].update(d.qpos)
        self.sha['qvel'].update(d.qvel)
        self.stage(-2,None,0)

    def stage(self,j,piece,off):
        assert off==self.n
        self.j,self.start,self.p=j,off,piece
        self.calls,self.pending=self.pending,{}
        self.errors,self.ik=self.ik,[]
        self.ledger.start(j,self.d,off)
        self.loc=None
        self.lines=[]
        self.tests={}
        self.tick=None
        self.i=None
        self.phase='init' if j==-2 else 'plan'
        self.notifications.append([j,off,None if piece is None else len(piece.q)])
        self.stages=[]
        self.load=0.

    def before(self,d,i,L):
        self.tick=self.n
        self.i=i
        self.pre=d.qpos.copy()
        self.v=d.qvel.copy()
        self.trace=self.single or self.n+1>=self.target
        self.tests={}
        self.lines=[]
        self.stages=[]
        self.loc=L
        self.load=float(L.get("load",0.))

    def guard(self,line,value):
        self.tests[line]=bool(value)
        self.lines.append(line)
        self.phase='step'

    def mark(self,line,loc):
        self.loc=loc
        self.lines.append(line)
        self.phase='step'
        if line in (128,133,140):
            self.stages.append([line,loc['raw'].copy()])

    def after(self,d):
        self.ledger.update(self.m,d,self.pre,self.v,self.n)
        self.sha["qpos"].update(d.qpos)
        self.sha["qvel"].update(d.qvel)
        self.sha["torques"].update(d.ctrl)
        self.n+=1
        if self.trace:
            assert self.tick+1==self.n

    def advance(self,span=1,single=False,plans=True):
        if self.done:return
        self.target=min(self.end,self.n+max(1,int(span)))
        self.single=bool(single)
        self.show_plans=bool(plans)
        try:
            next(self.motor)
        except StopIteration:
            assert self.n==self.end
            self.done=True
            self.phase="done"
        assert self.n<=self.end

    def current(self):
        d=self.d
        j=max(0,min(self.j,18))
        rows=self.ledger.measured(d)
        l=self.loc
        out=dict(n=self.n,total=self.end,start=self.start,stage=self.j,phase=self.phase,
                 i=self.i,tick=self.tick,done=self.done,lines=self.lines,tests=self.tests,
                 mode=self.mode,plans=self.notifications,counts=self.counts,
                 level=rows[j],ledger=rows,control=self.ledger.counter(),
                 point=self.ledger.live[j].tolist(),
                 water=float(100*(1-self.ledger.residue(j).sum()/self.ledger.mass)),
                 contacts=sorted(self.ledger.contacts,key=lambda a:-a[2])[:60],
                 calls=[[*k,num] for k,num in self.calls.items()],
                 ik=self.errors,foams=84,
                 length=0 if self.p is None else len(self.p.q),
                 force=bool(hasattr(self.p,'force_gains')),braking=float(getattr(self.p,'braking',0.)),
                 next_cmd=COMMANDS[self.j] if 0<=self.j<19 else None)
        self.notifications=[]
        if l is not None:
            i=self.i
            p=self.p
            wet=i<len(getattr(p,'wet',()))
            out.update(load=self.load,
                       updated=float(l.get("load",0.)) if 146 in self.lines else None,
                       demand=float(p.wet[i]) if wet else None,
                       touch=float(p.touch[i]) if wet else None,
                       wrench=float(l["u"]) if 139 in self.lines else None,
                       scale=float(l["k"]) if 132 in self.lines else None)
        if self.done:
            out["sha256"]={k:h.hexdigest() for k,h in self.sha.items()}
        return json.dumps(out,allow_nan=False)

    def values(self):
        l=self.loc
        if l is None:
            return np.empty(0)
        n=self.i
        d=self.d
        p=self.p
        fields=[self.pre,self.v,p.q[n],p.v[n],p.ff[n],l["kp"],l["kd"],d.qfrc_bias,
                l["tmp"] if 127 in self.lines else None,self.stages[0][1] if self.stages else None,
                self.stages[-1][1] if self.stages else None,d.ctrl if 141 in self.lines else None]
        return np.array([np.full(69,np.nan) if field is None else field[:69] for field in fields])

    def getFilm(self,j):
        return self.ledger.surface(j)

    def changed(self):
        return json.dumps(sorted(self.ledger.changed))
