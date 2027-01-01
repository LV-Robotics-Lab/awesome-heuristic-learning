"""Yield at executed source statements and replace blocking process pipes.

Numeric decisions, fits, iteration limits and original generator ordering stay
in camera.py. Printed channel IDs and k x 128-byte packets become two-element
messages. Other yields are probes: they never become a control or an image.
"""
import json
import math
import sys

PROGRAM = "/study/sim/p.zip/camera.py"
pending = {}
observed = []
quiet = 0


def clear_trace():
    global quiet
    quiet = 0
    pending.clear()
    observed.clear()


def path():
    frame = sys._getframe(1)
    functions = []
    while frame:
        if frame.f_code.co_filename == PROGRAM:
            n = frame.f_code.co_qualname.replace(".<locals>.", ".")
            functions.append(n.rsplit(".", 1)[-1] if n.count(".") > 1 else n)
        frame = frame.f_back
    return " › ".join(reversed(functions))


def entered(n):
    # One recorded invocation path plus a multiplicity for tight loops
    # (especially the least_squares residual, forward kinematics and distance).
    caller = path()
    key = n, caller
    if key not in pending:
        pending[key] = [caller, 0]
    pending[key][1] += 1


def measure(value):
    observed.append(value)
    return value


def value(x):
    if isinstance(x, np.ndarray):
        return x.tolist()
    if isinstance(x, np.generic):
        return x.item()
    if x is Ellipsis:
        return "LR"
    raise TypeError(type(x).__name__)


def pulse(line, *readings):
    if not quiet:
        payload = [readings, observed, list(pending.values())]
        _js.pause(line, path(), json.dumps(payload, default=value, allow_nan=False, separators=(",", ":")))
        observed.clear()
        pending.clear()
    return line


def check(n, result, *details):
    yield pulse(n, bool(result), *details)
    return result


def step_until_command(iterator):
    # The original next(s.run,None) stops at a bare yield in Arm.go.
    # Forward introspection yields until that exact suspension.
    for item in iterator:
        if item is None:
            break
        yield item


def blocking(iterator):
    # Python's built-in min calls the key callback synchronously. Preserve
    # that behavior and count these IK calls at the enclosing line.
    global quiet
    quiet += 1
    try:
        while True:
            try:
                next(iterator)
            except StopIteration as end:
                return end.value
    finally:
        quiet -= 1


def fit_views(f, keys, m, d, renderer):
    out = []
    for k in keys:
        out.append((yield from f(k, m, d, renderer)))
    return out


def mask(pixels):
    _js.mask(np.ascontiguousarray(pixels, dtype=np.uint8))


def compile_policy(code, namespace, trace=True):
    lines = code.splitlines()
    assert len(lines) == 269
    def at(n, old, new):
        assert lines[n-1].count(old) == 1, (n, old)
        lines[n-1] = lines[n-1].replace(old, new)
    at(157, "h.readline()", "(yield from h.readline())")
    at(170, "print(k,flush=True)", "yield k,None")
    at(171, "sys.stdin.buffer.read", "_input")
    at(210, "see(k)", "(yield from see(k))")
    at(236, "see(0)", "(yield from see(0))")
    at(247, "[fit(k,M,d,r)for k in [[1,2],[3,4],[5]][i-2]]",
       "(yield from _views(fit,[[1,2],[3,4],[5]][i-2],M,d,r))")
    at(265, "see(0)", "(yield from see(0))")
    for n in (263, 269):
        suffix = ";sys.stdout.buffer.flush();rows=[]" if n == 263 else ""
        at(n, "print(len(rows),flush=True);sys.stdout.buffer.write(A(rows).tobytes())"+suffix,
           "yield len(rows),A(rows).tobytes()" + (";rows=[]" if n == 263 else ""))
    namespace.update(_views=fit_views)
    if not trace:
        exec(compile("\n".join(lines), PROGRAM, "exec"), namespace)
        return

    # Delegation makes the optimizer, template matcher and the nested
    # interpolation loops inspectable without synthesizing a second call.
    at(30, "next(s.run,None)", "yield from _next(s.run)")
    at(70, "s.ik", "yield from s.ik")
    at(101, "s.ik(a,x,D(b+l+v))", "_blocking(s.ik(a,x,D(b+l+v)))")
    at(109, "return s.go(a,n.r_[s.ik(a,c,r),j]", "yield from s.go(a,n.r_[(yield from s.ik(a,c,r)),j]")
    at(254, "w=letters(I)", "w=yield from letters(I)")
    at(258, "v=agent.step", "v=yield from agent.step")
    at(265, "letters((yield from see(0)))", "(yield from letters((yield from see(0))))")
    for n, expression in (
        (238, "(n.ptp(I,2)>22).sum()"),
        (238, "b-a"),
        (238, "abs(n.diff(I[141:244,228:293].mean(2))).max()"),
        (113, "n.linalg.norm(s.p[i]-p)"), (117, "s.p[i,2]"),
        (266, "n.linalg.norm(p[:2]-1000*d.xpos[19+j,:2])"),
    ):
        at(n, expression, "_measure("+expression+")")
    for n in (50, 53, 63, 71, 73, 83, 85, 93, 96, 103, 113, 117, 119, 123, 136, 213, 219, 233, 246, 248, 264, 266):
        line = lines[n-1].strip()
        assert line.startswith("if "), line
        test = line[3:line.rindex(":") if n != 213 else len(line)-1]
        extra = {
            93:",i,p", 96:",i,x,G", 113:",i", 117:",i", 233:",t", 266:",j,p,1000*d.xpos[19+j,:2]",
        }.get(n,"")
        at(n, "if "+test+":", f"if (yield from _check({n},{test}{extra})):" )

    # The original one-liners sometimes contain more than one statement.
    # A conditional assignment only reports a value when its branch runs.
    after = {
        28:"s.q", 29:"s.p", 31:"e", 32:"s.I", 34:"u",
        45:"a,c", 46:"best", 48:"t.nfev,t.cost,t.x", 49:"best",
        54:"s.phase,a,d", 55:"b", 57:"k,d,x", 58:"x", 59:"a,s.c[a]", 60:"s.photo",
        64:"p", 66:"k,h,w,c", 69:"a,x", 70:"a,u[a,:6]", 72:"w", 74:"u[:,6]", 76:"u[:,6]",
        80:"J,B", 81:"i,retry", 84:"e", 86:"i,retry", 87:"i", 88:"G", 89:"f",
        91:"p", 92:"o", 94:"x", 95:"x", 97:"y", 98:"h", 99:"b", 100:"l", 101:"l",
        102:"b+l,l",104:"z",105:"F",106:"U",107:"y",110:"u",112:"f",
        121:"d,c",122:"c",124:"c",125:"M",126:"r",128:"U",129:"c,d",131:"c",
        135:"i",137:"s.phase",
        157:"k",159:"k",161:"len(s.u)",162:"s.j,len(s.u)",163:"s.phase,s.i",
        183:"l",184:"1014/F",185:"len(grid)",186:"cost",188:"i,int(mask.sum())",
        189:"mu,a",190:"len(q)",192:"ch,len(B)",193:"cen,b",194:"w",195:"o",
        196:"i,j,cost[i,j]",197:"i,j",199:"i,j,cost[i,j]",200:"j,pos[j]",
        210:"k",211:"x,y,z,s",212:"I.shape",216:"len(xy)",217:"o,a",218:"a",
        220:"a",221:"h[0],h[-1]",222:"b",223:"o",224:"w",226:"k,t,w",
        227:"t",228:"C.shape",229:"len(a)",230:"J.shape",231:"dw",232:"w",
        236:"I.shape",237:"a,b,c",238:"i",239:"t",240:"len(g)",245:"len(g)",247:"w",
        249:"x,y,a",250:"g",251:"e.tag",252:"x,y,a",253:"x,y,a",255:"j,p",
        256:"H",258:"k,v",259:"len(rows),agent.phase,agent.i",261:"done",267:"j,p",
    }
    before = {
        35:"u", 51:"best,u", 61:"k,d",75:"300",77:"k,d",78:"550",109:"a,c,j,d,f",
        111:"a,x+h,f,retry",114:"a,x",115:"a,x",116:"a,x+h",118:"a,y+h",
        130:"a,c",132:"a,c",133:"a,y+h",134:"a", 170:"k",201:"pos",234:"w",
        263:"len(rows),done",269:"len(rows),done",
    }
    by_arm = "if s._sample: "
    by_move = "if k==1 or k==d or k==(d*76+99)//100 or k%64==0: "
    by_plan = "if k%64==0 or agent.photo or agent.phase=='done' and done in (0,1,175): "
    by_send = "if s.j==1 or s.j==len(s.u) or s.j%125==0: "
    def checkpoint(n, fields, pad):
        condition = (by_arm if 28<=n<=35 else by_move if 57<=n<=61 else
                     by_send if n in (162,163) else by_plan if n in (258,259,261) else "")
        return pad+condition+f"yield _pulse({n},{fields})"

    body=[]
    for n, line in enumerate(lines, 1):
        pad=" "*(len(line)-len(line.lstrip()))
        if n in before:
            body.append(checkpoint(n,before[n],pad))
        body.append(line)
        if n in (12,19,27,36,41,42,52,62,108,141,153,169,172,175,177,182,202,209,235,241):
            # Inline functions with a return on the same line are handled below.
            if line.endswith(":"):
                body.append(pad+f" _enter({n})")
            elif n in (153,):
                body[-1] = line.replace(":return ", f":_enter({n});return ")
            else:
                raise AssertionError((n, line))
        if n == 26:
            body.append(pad+"s._tick=0")
        elif n == 27:
            body.append(pad+" s._sample=s._tick%64==0;s._tick+=1")
        elif n == 188:
            body.append(pad+"_mask(mask)")
        elif n == 216:
            body.append(pad+"_mask(mask)")
        elif n == 260:
            # Flush Python calls on the actual prediction step. Waiting for
            # a sampled interpolation would attribute several Arm.step calls
            # to the next iteration and obscure where they ran.
            body.append(pad+"yield _pulse(260,k)")
        if n in after:
            body.append(checkpoint(n,after[n],pad))
    namespace.update(_next=step_until_command, _check=check, _pulse=pulse, _blocking=blocking,
                     _enter=entered, _mask=mask, _measure=measure)
    exec(compile("\n".join(body), PROGRAM, "exec"),namespace)
