"""Mark actual statements and calls in the upstream code. Do not run a second policy to draw the trace."""
import ast
import functools
import json
import sys
import types
import numpy as np

stack, calls, ops = [], [], []


def wrap(name, fn):
    @functools.wraps(fn)
    def active(*args, **kw):
        stack.append(name)
        path = ' › '.join(stack)
        if calls and calls[-1]['path'] == path:
            calls[-1]['n'] += 1
        else:
            calls.append(dict(path=path, n=1))
        try:
            return fn(*args, **kw)
        finally:
            stack.pop()
    return active


def mark(pos, **data):
    ops.append(dict(pos=pos, owner=' › '.join(stack), calls=calls.copy(), **data))
    calls.clear()


def observe(line, d, result=None):
    # Constants below are source line numbers. A branch absent at runtime emits no marks.
    if line == 56:
        mark(line, vane=d['obs']['vanes'], anemo=d['obs']['ws'])
    elif line == 83:
        mark(line, centre=result[0], width=result[1])
    elif line == 59:
        mark(line, sigma=d['sd'])
    elif line == 45:
        mark(line, width=result.shape[1], low=result.sum(0).min(), high=result.sum(0).max())
    elif line == 93:
        mark(line, delta=d['self'].grid[result.argmax()])
    elif line == 98:
        mark(line, inferred=result)
    elif line == 65:
        mark(line, shift=d['shift'])
    elif line == 70:
        mark(line, wd=d['self'].wd, belief=d['self'].belief.copy())
    elif line == 71:
        mark(line, ws=d['self'].ws)
    elif line == 103:
        mark(line, dev=d['dev'], weight=d['w'])
    elif line == 108:
        mark(line, turbine=int(d['i']), trials=d['trial'][d['i']].copy(),
             sweep={-25:1,-12:2,-3:3}[d['step'][0]])
    elif line == 111:
        # Read-only break down of the selector in the original assignment.
        i = int(d['i'])
        expected = d['p'].sum(0).reshape(-1,5) @ d['w']
        scores = expected - d['price']
        angles = d['trial'][i]
        assert angles[scores.argmax()] == d['offset'][i]
        mark(line, picked=d['offset'][i], turbine=i, scores=scores,
             price=d['price'], index=int(scores.argmax()))
    elif line == 72:
        mark(line, action=result)
    elif line == 506:
        mark(line, action=result)
    elif line == 440:
        mark(line, heading=d['self'].heading)
    elif line == 441:
        mark(line, yaw=d['yaw'], wind=d['s'].wd[d['t']], speed=d['s'].ws[d['t']])
    elif line == 442:
        mark(line, field=latest)
    elif line == 443:
        mark(line, mw=d['farm'])
    elif line == 446:
        mark(line, power=result[0]['power'])
    return result


class Tap(ast.NodeTransformer):
    def __init__(self, lines, base):
        self.lines = lines
        self.base = base

    def visit(self, node):
        node=super().visit(node)
        if isinstance(node, ast.stmt) and node.lineno in self.lines:
            args=[ast.Constant(node.lineno+self.base),ast.Call(ast.Name('locals',ast.Load()),[],[])]
            if isinstance(node, ast.Return):
                node.value=ast.Call(ast.Name('observe',ast.Load()),args+[node.value],[])
            else:
                after=ast.Expr(ast.Call(ast.Name('observe',ast.Load()),args,[]))
                return [node, ast.copy_location(after,node)]
        return node


def load(name, text, lines=(), base=0):
    mod=types.ModuleType(name)
    mod.__file__=name+'.py'
    sys.modules[name]=mod
    tree=Tap(lines,base).visit(ast.parse(text))
    mod.observe=observe
    exec(compile(ast.fix_missing_locations(tree),mod.__file__,'exec'),vars(mod))
    return mod


def solve(pos, wd, ws, yaw, physics, derate):
    global latest
    assert physics=='main' and derate is None
    latest=port.downwind(pos,wd,ws,yaw,table)
    return latest['power'][:,None]


def prepare(raw):
    global sites, table, E, P, G, port
    src=json.loads(raw)
    sites=json.loads(src['sites.json'])
    table=json.loads(src['dtu.json'])
    E=load('env',src['env.py'],{240,241,242,243,246},200)
    P=load('v20_restart',src['v20_restart.py'],{56,59,65,70,71,72,83,45,93,98,103,108,111})
    G=load('v00_greedy',src['v00_greedy.py'],{6},500)
    port=load('offshore',src['offshore.py'])
    # The only substituted API is the uniform-source PyWake main solver.
    E.farm_power=wrap('farm_power',solve)
    port.downwind=wrap('downwind',port.downwind)
    E.WakeEnv.step=wrap('WakeEnv.step',E.WakeEnv.step)
    G.Policy.__call__=wrap('v00',G.Policy.__call__)
    P.farm=wrap('farm',P.farm)
    for name in ('__call__','read_vanes','plan','power_likelihood','speed_from_power'):
        setattr(P.Policy,name,wrap('v20' if name=='__call__' else name,getattr(P.Policy,name)))


def unbox(x):
    return x.tolist()


def pack(x):
    return json.dumps(x,default=unbox,allow_nan=False,separators=(',',':'))


def begin(key):
    global env, base, obs, greedy, policy, baseline
    if key in sites:
        sc=E.Scenario(**{k:np.asarray(v) if isinstance(v,list) else v for k,v in sites[key].items()})
    else:
        sc=E.make_scenario(int(key))
    env=E.WakeEnv(sc,sensors='turbine')
    base=E.WakeEnv(sc,sensors='turbine')
    obs,greedy=env.reset(),base.reset()
    policy,baseline=P.Policy(),G.Policy()
    return pack(dict(pos=sc.pos,count=len(sc.ws),family=sc.family))


def pull():
    global obs,greedy
    ops.clear()
    calls.clear()
    tick=env.t
    stack[:]=['vane']
    v=baseline(greedy,tick)
    greedy,mb,b_end,_=base.step(v)
    n=len(ops)
    stack[:]=['steer']
    h=policy(obs,tick)
    obs,mw,end,_=env.step(h)
    assert b_end==end and not calls
    return pack([tick+1,n,end,ops])
