
"""Suspend at real controller and environment expressions, including sensor writes."""
import inspect

# Entries are inserted *after* the corresponding expression has executed.
# All values are read directly from the current frame.
EVENTS={
    'arena.py':{
        78:'reset, data.qpos.tolist(), case.mu',
        84:'read, k, obs.pose[0], obs.pose[1], obs.twist[0], obs.twist[1]',
        89:'bounded, commands[k].tolist()',
        92:'force, data.xfrc_applied[base,1]',
        93:'advance, data.time, data.qpos[:7].tolist(), data.qvel[:2].tolist()',
        109:'hold, len(dist[hold]), values',
        117:'judge, _out',
    },
    'offset.py':{53:'inject, pose[0], bias, drift'},
    'sensitivity.py':{26:'inject, noisy[0], bias, 0.'},
    'relative.py':{12:'save, self.x_at_reset',14:'subtract, pose[0], self.x_at_reset'},
    'policy.py':{
        27:'target, targets.copy()',
        28:'torque, _out.tolist()',
        34:'ramp, envelope',
        66:'target, _out.tolist()',
        69:'velocity, float(np.max(np.abs(velocity)))',
        72:'torque, _out.tolist()',
        75:'ramp, envelope',
        82:'ramp, envelope',
        94:'heading, x, y, heading',
        96:'plan, vx, vy',
        99:'steer, forward, left, turn',
        101:'brake, self.stopped',
        102:'ramp, blend',
        104:'fade, blend',
    },
}


def instrument(tree, file):
    mapping=EVENTS[file].copy()

    class Rewrite(ast.NodeTransformer):
        def visit_Call(self,node):
            node=self.generic_visit(node)
            key=node.func
            if ((isinstance(key,ast.Name) and key.id in ('controller','score','rollout','trot')) or
                    (isinstance(key,ast.Attribute) and key.attr in ('feet','track','gait'))):
                return ast.copy_location(ast.YieldFrom(value=node),node)
            return node

        def generic_visit(self,node):
            result=super().generic_visit(node)
            if not (isinstance(node,ast.stmt) and node.lineno in mapping):
                return result
            line=node.lineno
            label, values=mapping.pop(line).split(', ',1)
            pause=ast.parse(f"yield _stop({line},'{label}',{values})").body[0]
            ast.increment_lineno(pause,line-1)
            if file=='policy.py' and line==27:
                cond=ast.parse('len(targets)==12',mode='eval').body
                pause=ast.copy_location(ast.If(test=cond,body=[pause],orelse=[]),node)
            if isinstance(node,ast.Return):
                assignment=ast.copy_location(ast.Assign(
                    targets=[ast.Name(id='_out',ctx=ast.Store())],value=node.value),node)
                node.value=ast.Name(id='_out',ctx=ast.Load())
                return [assignment,pause,node]
            return [result,pause]

    tree=Rewrite().visit(tree)
    if mapping:
        raise ValueError(f'Missing source stops in {file}')
    # metrics() now suspends twice. Keep its original return and consumer.
    for node in ast.walk(tree):
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id=='dict':
            for keyword in node.keywords:
                x=keyword.value
                if isinstance(x,ast.Call) and isinstance(x.func,ast.Name) and x.func.id=='metrics':
                    keyword.value=ast.copy_location(ast.YieldFrom(value=x),x)
    return ast.fix_missing_locations(tree)


monitor=sys.monitoring
monitor.use_tool_id(monitor.PROFILER_ID,'go2')
calls=[]
known=set()
active=False
player=None


def route(frame):
    parts=[]
    while frame:
        c=frame.f_code
        if c in known:
            parts.append(c.co_qualname.replace('.<locals>.','.'))
        frame=frame.f_back
    return ' › '.join(parts[::-1])


def arrived(code,offset):
    if active:
        p=route(sys._getframe(1))
        if calls and calls[-1]['path']==p:
            calls[-1]['n']+=1
        else:
            calls.append(dict(path=p,n=1))


monitor.register_callback(monitor.PROFILER_ID,monitor.events.PY_START,arrived)


def observe(modules):
    def register(code):
        if code in known:
            return
        known.add(code)
        monitor.set_local_events(monitor.PROFILER_ID,code,monitor.events.PY_START)
        for c in code.co_consts:
            if inspect.iscode(c) and c.co_name in ('sensor','observe'):
                register(c)
    for module in modules.values():
        for obj in vars(module).values():
            if getattr(obj,'__module__',None)!=module.__name__:
                continue
            if inspect.isfunction(obj):
                register(obj.__code__)
            elif inspect.isclass(obj):
                for f in vars(obj).values():
                    if inspect.isfunction(f) and f.__code__.co_filename in EVENTS:
                        register(f.__code__)
    for fn in (mj_step,mj_forward):
        register(fn.__code__)


def stop(line,kind,*values):
    global tick,last_force,last_steer
    if kind=='read':
        tick=values[0]
    owner=route(sys._getframe(1))
    data=dict(pos=line,op=kind,items=values,owner=owner,calls=calls.copy(),cycle=tick+1)
    calls.clear()
    # A play-frame boundary is at most five control ticks apart. Stop earlier at
    # actual branch transitions. Single-step mode still requests one expression.
    boundary=kind in ('reset','brake','hold','judge')
    if kind=='advance':
        boundary=(tick+1)%5==0 or tick in (2249,2250,2499)
    if kind=='force':
        boundary=values[0]!=last_force
        last_force=values[0]
    if kind=='steer':
        signature=tuple(0 if abs(v)<.03 else 1 if v>0 else -1 for v in values)
        boundary=signature!=last_steer
        last_steer=signature
    if tick==0 and kind in ('read','inject','save','subtract','heading','plan','steer','target','torque','bounded'):
        boundary=True
    data['cycleEnd']=bool(boundary)
    return data


def traced_start(text):
    global active,tick,last_force,last_steer,player
    if player is not None:
        player.close()
    tick=0
    last_force=0.
    last_steer=None
    calls.clear()
    active=True
    player=dispatch(traced,json.loads(text))


def traced_next(limit,stop_cycle):
    global active,player,last_result
    packet=[]
    for i in range(limit):
        point=next(player)
        packet.append(point)
        if point['op']=='judge':
            try:
                next(player)
            except StopIteration as result:
                last_result=result.value
                point['last']=True
                point['digest']=last_result[0]['trace_sha256']
                player=None
                active=False
                break
            raise ValueError('Unexpected events after score')
        if stop_cycle and point['cycleEnd']:
            break
    return encode(packet)
