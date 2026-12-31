"""Run a pinned source. Only pause at actual decisions and generator boundaries."""
import ast
import hashlib
import json
from pathlib import Path
from random import Random
import sys
from types import CodeType

import js
import numpy as np
from goal_jepa.camera import patches
from goal_jepa.model import Model

HERE=Path('/rail')
FIT=json.loads((HERE/'fits.json').read_text())
PARAM=json.loads((HERE/'weights.json').read_text())
origins={}
codes={}
visited=[]
mon=sys.monitoring
tool=mon.PROFILER_ID
mon.use_tool_id(tool,'Motion JEPA')


def enter(code,offset):
    f=sys._getframe(1)
    path=[]
    while f is not None:
        if f.f_code in origins:
            path.append(origins[f.f_code])
        f=f.f_back
    if path: js.rail_event(' › '.join(reversed(path)))


def observe(code,lineno):
    if code.co_filename.endswith('/'+file):
        visited.append(lineno)
    elif code.co_filename.endswith('/adaptive.py'):
        visited.append(-10000-lineno)
    elif code.co_filename.endswith('/model.py'):
        visited.append(-lineno)
    elif code in adapters:
        visited.append(projections.__code__.co_firstlineno-1-lineno)


def watch(code):
    if code in origins: return
    origins[code]=code.co_name
    mon.set_local_events(tool,code,mon.events.PY_START|mon.events.PY_RESUME|mon.events.LINE)
    for c in code.co_consts:
        if isinstance(c,CodeType):watch(c)


mon.register_callback(tool,mon.events.PY_START,enter)
mon.register_callback(tool,mon.events.PY_RESUME,enter)
mon.register_callback(tool,mon.events.LINE,observe)
file=''
for f in (patches,Model.planner,Model.costs,Model.direct,Model.predict,Model.mlp,Model.encode):
    watch(f.__code__)


def projections(history):
    # Same order of operations as the published motion.bench.forecasts controls.
    moment=(history.sum(1).transpose(0,2,1)@(np.arange(320)-159.5))/200000
    return moment@(np.array(PARAM['guide'])/1e4)


def reference(method,z):
    if method=='rgb':return 0.
    if method=='latest':f=z[2]
    elif method=='constant':f=3*z[2]-2*z[1]
    elif method=='linear':f=z@np.array(FIT['line'])
    elif method=='clipped':f=z@np.array(FIT['clipped'])
    else:raise ValueError(method)
    return float(np.clip(f,-20,20))


def matching(photo):
    means=np.asarray(FIT['means'],np.float32)
    columns=np.square(means[:,None]-patches(photo)[None]).sum(-1).argmin(1)
    return [int(n) for n in columns]


def control(method,photo,history):
    columns=matching(photo)
    yield ('match',columns)
    if method!='rgb':
        z=projections(history)
        yield ('feature',z.tolist())
        estimate=reference(method,z)
    else:estimate=0.
    yield ('predict',estimate)
    yield from actor(columns,estimate)


adapters={f.__code__ for f in (matching,projections,reference,control)}
for f in (matching,projections,reference,control):
    watch(f.__code__)


spans={}
class Stops(ast.NodeTransformer):
    """Add generator breaks after computation. Keep every original expression."""
    def __init__(self,name):
        self.file=name
        self.hits=[]

    def report(self,node,key,expr):
        self.hits.append(key)
        if self.file=='compact.py':
            spans[key]=[node.col_offset,node.end_col_offset]
        pause=ast.parse(f"yield ({key!r},{expr})").body[0]
        ast.increment_lineno(pause,node.lineno-1)
        return [node,pause]

    def visit_Assign(self,node):
        target=ast.unparse(node.targets[0])
        if self.file=='compact.py':
            if target=='I' and node.lineno==5:
                return self.report(node,'feature','I.tolist()')
            if target=='N' and node.lineno==5:
                return self.report(node,'predict','float(N)')
            if target=='J':
                return self.report(node,'slot','[int(c),int(J)]')
        if self.file=='controller.py' and target=='slot':
            return self.report(node,'slot','[int(job),int(slot)]')
        return node

    def visit_Expr(self,node):
        if self.file=='adaptive.py' and ast.unparse(node).startswith('self.history.append('):
            return self.report(node,'monitor','self.history[-1]')
        if isinstance(node.value,ast.YieldFrom) and node.lineno==37:
            if self.file=='template.py' and 'columns[j]' in ast.unparse(node):
                return list(reversed(self.report(node,'slot','[int(j),int(columns[j])]')))
            if self.file=='fixed.py' and '90 * c' in ast.unparse(node):
                return list(reversed(self.report(node,'slot','[int(c),int(c)]')))
        return node


def install(name):
    global file,actor
    file=name
    if name not in codes:
        path=HERE/name
        finder=Stops(name)
        syntax=finder.visit(ast.parse(path.read_text(),str(path)))
        assert finder.hits==(['feature','predict','slot'] if name=='compact.py' else ['slot']),finder.hits
        script=compile(ast.fix_missing_locations(syntax),str(path),'exec')
        ns={'__name__':'program'}
        exec(script,ns)
        codes[name]=ns['policy']
        watch(codes[name].__code__)
    actor=codes[name]


def instrument_monitor():
    # The outer generator passes the original arm's requests through unchanged.
    # Insert a pause only once both measured distances have been logged.
    import controller
    controller.policy=actor
    path=HERE/'goal_jepa/adaptive.py'
    finder=Stops('adaptive.py')
    syntax=finder.visit(ast.parse(path.read_text(),str(path)))
    assert finder.hits==['monitor']
    ns={'__name__':'goal_jepa.adaptive','__package__':'goal_jepa'}
    exec(compile(ast.fix_missing_locations(syntax),str(path),'exec'),ns)
    monitor=ns['Monitor']
    for f in (ns['direct_slot'],monitor.__init__,monitor.choose,monitor.policy):
        watch(f.__code__)
    return monitor


program=reply=None
def reset(seed,state):
    global cast,noise,disturbance,reply,program
    if program is not None:program.close()
    program=reply=None
    n=int(seed)
    cast=Random(n^0xCAB1E)
    noise=np.random.default_rng(n)
    if state:
        v,a,b=json.loads(state)
        disturbance=Random()
        disturbance.setstate((v,tuple(a),b))
    visited.clear()


def photo(raw,seed,digest):
    global image
    base=np.frombuffer(raw.to_py(),dtype=np.uint8).reshape(240,320,3)
    salt=np.random.default_rng(int(seed)).integers(-1,2,base.shape,dtype=np.int16)
    image=np.clip(base+salt,0,255).astype(np.uint8)
    if hashlib.sha256(image.tobytes()).hexdigest()!=digest:raise ValueError('Different goal camera')
    return image


def configure(method,frames):
    global program
    past=None
    if frames is not None:
        past=np.frombuffer(frames.to_py(),dtype=np.uint8).reshape(3,240,320,3).copy()
    if method=='jepa':program=actor(image.copy(),past)
    elif method=='fixed':program=actor()
    elif method in ('adaptive','softmax','full'):
        if 'watch' not in codes:codes['watch']=instrument_monitor()
        program=codes['watch'](image.copy(),method).policy()
    elif method in ('direct','forward'):
        program=actor(Model().planner(image.copy(),method))
    elif method=='template':
        columns=matching(image)
        program=actor(lambda head,l:columns[l])
    else:program=control(method,image.copy(),past)


def random_shift(a,b):return disturbance.uniform(a,b)
def lighting():return json.dumps([cast.uniform(.45,.58) for _ in range(3)]+[cast.uniform(.34,.41)])


def expose(frame):
    global reply
    raw=np.frombuffer(frame.to_py(),dtype=np.uint8).reshape(240,320,3)
    reply=np.clip(raw+noise.integers(-1,2,raw.shape,dtype=np.int16),0,255).astype(np.uint8)
    return reply


def resume():
    global reply
    visited.clear()
    try:output=program.send(reply)
    except StopIteration:return json.dumps(['stop',None,visited,None])
    reply=None
    g=program
    while hasattr(g.gi_yieldfrom,'gi_frame'):g=g.gi_yieldfrom
    n=g.gi_frame.f_lineno if g.gi_code.co_filename.endswith('/'+file) else None
    if g.gi_code.co_filename.endswith('/adaptive.py'):
        if isinstance(output,tuple) and output[0]=='monitor':
            n=-10000-g.gi_frame.f_lineno
        else:
            n=next((i for i in reversed(visited) if i>0),None)
    if type(output) is tuple:
        kind,value=output
        if file=='compact.py' and n is not None and kind in spans:
            n=dict(line=n,span=spans[kind])
        if file=='template.py' and n is None and visited:
            n=visited[-1]
    elif type(output) is int and output in (0,1,2):
        kind,value='request',output
    else:
        if output.shape!=(14,) or not np.isfinite(output).all():raise ValueError('Invalid target')
        kind,value='action',output.tolist()
    return json.dumps([kind,value,visited,n],allow_nan=False,separators=(',',':'))


def matrices():
    return json.dumps({name:value.tolist() for name,value in Model().params.items()})
