"""Turn selected real Python expressions into resumable stops without re-evaluation."""
def pause(op,*values):
    f=sys._getframe(1)
    owner=f.f_code.co_name
    path='run.py' if owner=='_episode' else 'run.py › '+owner
    row=[op,values,calls.copy(),path]
    calls.clear()
    return row


def solve(A,b):
    global stats
    entered('numpy.linalg.lstsq')
    result=np.linalg.lstsq(A,b)
    x,residuals,rank,singular=result
    loss=float(np.linalg.norm(A@x-b))
    stats=(A.shape[0],A.shape[1],int(rank),loss,float(singular[-1]))
    return result


def clip(*args):
    entered('numpy.clip')
    return np.clip(*args)


def inspector(x,n):
    return (*stats,x[n+2::3].tolist(),float(np.linalg.norm(x[:n])))


def marked(text,node):
    y=ast.parse('yield _pause('+text+')').body[0]
    ast.increment_lineno(y,node.lineno-1)
    return ast.copy_location(y,node)


def prepare_trace(run,walk,ns,space):
    fn=next(n for n in walk.body if isinstance(n,ast.FunctionDef) and n.name=='f')
    additions={
        5:"'state', t, c.tolist(), float(m), V.tolist(), X.tolist()",
        6:"'anchor', f.s[0], F.tolist(), D.pos.tolist()",
        7:"'pose', float(w), float(abs(e).max())",
        8:"'point', int(b), p.tolist(), float(u), bool(a), g.tolist(), float(Z[-1])",
        9:"'weights', W.tolist(), A.shape[0], L.shape[0]",
        10:"'solve', _inspect(x,n), Z[2::3].tolist()",
        11:"'torque', _tau.tolist()"
    }
    # Preserve expression order within each minified line. E.g. the per-point
    # pause follows the append to Y and the solve pause follows reweighting.
    for i,node in enumerate(fn.body):
        if isinstance(node,ast.If) and node.lineno==6:
            node.body.append(marked(additions.pop(6),node))
        if isinstance(node,ast.For):
            if node.lineno==10:
                call=next(k for k in ast.walk(node) if isinstance(k,ast.Call) and
                          isinstance(k.func,ast.Attribute) and k.func.attr=='lstsq')
                call.func=ast.copy_location(ast.Name(id='_solve',ctx=ast.Load()),call.func)
            node.body.append(marked(additions.pop(node.lineno),node))
    out=[]
    for idx,node in enumerate(fn.body):
        line=node.lineno
        if isinstance(node,ast.Return):
            out.append(ast.copy_location(ast.Assign([ast.Name('_tau',ast.Store())],node.value),node))
            out.append(marked(additions.pop(11),node))
            node.value=ast.Name('_tau',ast.Load())
        out.append(node)
        if line in (5,7,9) and fn.body[idx+1].lineno!=line:
            out.append(marked(additions.pop(line),node))
    if additions:
        raise ValueError('Missing policy stop')
    fn.body=out
    space.update(_pause=pause,_solve=solve,_inspect=inspector)
    exec(compile(ast.fix_missing_locations(ast.Module(body=[fn],type_ignores=[])),'walk.py','exec'),space)

    loop=next(node for node in ast.walk(run) if isinstance(node,ast.While))
    before,control,push,after,check=[n for n in loop.body if n.lineno<=41][1:]
    call=next(node for node in ast.walk(control) if isinstance(node,ast.Call) and
              isinstance(node.func,ast.Subscript))
    call_parent=control.value.args[0]
    assert call_parent.value is call and ast.unparse(call.func)=="space['f']"
    call_parent.value=ast.copy_location(ast.YieldFrom(value=call),call)
    control.value.func=ast.Name('_clip',ast.Load())
    criterion=copy.deepcopy(check.test)
    check.body=[ast.copy_location(ast.Break(),check)]
    check.test=ast.Name('_fell',ast.Load())
    terminal=ast.copy_location(ast.Assign([ast.Name('_fell',ast.Store())],criterion),check)
    loop.body=[
        before,marked("'sample', d.time, d.contact.pos.tolist(), d.contact.geom2.tolist()",before),
        control,marked("'clip', d.ctrl.tolist()",control),
        push,marked("'force', float(d.xfrc_applied[1,1])",push),
        after,marked("'advance', d.time, d.qpos[:7].tolist()",after),
        terminal,marked("'test', bool(_fell), d.subtree_com[1].tolist(), d.time",check),check]
    # Replace only the terminal CLI print. The duration and fall predicate are
    # those in the original script. A post-step COM read keeps its native timing.
    loop.orelse=[marked("'end', d.time, d.subtree_com[1].tolist()",loop.orelse[0])]
    frame=ast.parse('def _episode(M,d,limit,motor,speed,a,mass,height,space,view):\n pass')
    frame.body[0].body=[loop]
    ns.update(_pause=pause,_clip=clip)
    exec(compile(ast.fix_missing_locations(frame),'run.py','exec'),ns)
    return ns['_episode']


def advance(ticks,one,until_push):
    rows=[]
    ended=False
    while ticks>0:
        x=next(stream)
        rows.append(x)
        if x[0]=='end' or x[0]=='test' and x[1][0]:
            ended=True
            break
        if one or until_push and x[0]=='force' and x[1][0]:
            break
        if x[0]=='test':
            ticks-=1
    return encode([rows,ended])


def raw_state():
    return encode([live.qpos.tolist(),live.qvel.tolist(),live.ctrl.tolist()])
