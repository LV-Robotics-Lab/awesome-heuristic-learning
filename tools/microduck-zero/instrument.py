"""Insert after-statement taps into a temporary copy of the pinned C file.
The checked-in original never changes. Both builds are tested on every packet.
"""
from hashlib import sha256

DIGEST = "a035d046007e1c91c57cd9d04ad7cd69b7283aeaf32c4cdfe692af5919beecad"


def instrument(raw):
    assert sha256(raw).hexdigest() == DIGEST
    lines = [""] + raw.decode().splitlines()
    sites = []
    functions = {43: "clamp", 48: "valid", 56: "zero_reset", 67: "control", 145: "zero_step",
                 150: "zero_step_gait"}
    helper = {
        43: "x lo hi", 48: "count", 56: "mode", 67: "t move turn g->hz",
        145: "dt_us", 150: "dt_us state->elapsed_us state->mode",
    }

    def site(start, fields="", *, end=None, action="", main=True):
        fn = functions[max(i for i in functions if i <= start)]
        main = main and fn not in ("clamp", "valid")
        labels = fields.split()
        assert len(labels) <= 6
        ix = len(sites)
        sites.append(dict(fn=fn, first=start, last=end or start, fields=labels, action=action, main=main))
        args = [str(ix), str(start), str(int(main)), *labels, *(["0"] * (6 - len(labels)))]
        return "seen(" + ",".join(args) + ")"

    def add(start, fields="", end=None, *, action="", main=True):
        n = end or start
        lines[n] += " " + site(start, fields, end=end, main=main, action=action) + ";"

    def replace(n, before, after):
        assert lines[n].count(before) == 1, (n, lines[n])
        lines[n] = lines[n].replace(before, after)

    def before(n, fields, action="call", **kw):
        lines[n] = site(n, fields, action=action, **kw) + "; " + lines[n]

    def decision(start, fields="", end=None):
        """Keep the original short circuits. Read only the final truth value."""
        n=end or start
        replace(start, "if (", "{ int yes = (")
        old = ") {" if lines[n].endswith(") {") else ") "
        pos = lines[n].rindex(old)
        tap = site(start, ("yes " + fields).strip(), end=n, action="test")
        lines[n] = lines[n][:pos] + "); " + tap + "; if (yes" + lines[n][pos:]
        return n

    def returned(n, fields):
        pos=lines[n].index("return")
        expr=lines[n][pos+7:].strip().rstrip(";")
        typ="double" if n==45 else "int"
        tap = site(n, ("answer " + fields).strip(), action="leave")
        lines[n] = lines[n][:pos] + f"{typ} answer=({expr}); {tap}; return answer;"

    def loop(n, labels, extra, main=False):
        line=lines[n]
        pos=line.index(") ")+2
        header=line[:pos]
        op=line[pos:]
        now=site(n, labels, action="loop", main=main)
        tail=site(n, extra, action="value", main=main)
        lines[n]=header+"{ "+now+"; "+op+" "+tail+"; }"

    # Actual call entries and helper returns.
    for n,args in helper.items():
        index = n+1
        while lines[index].strip() != "{":
            index+=1
        add(n, args, index, action="enter")
    returned(45, "x lo hi")
    add(50, "i count", action="loop")
    lines[51] = ("int yes=!isfinite(values[i]); " + site(51,"yes i values[i]",action="test")
                 + "; if(yes) return 0;")
    returned(53, "count")
    before(58, "mode", action="test")
    replace(59, "!valid(", "(" + site(59, "mode", action="call") + ", !valid(")
    replace(59, ")) return", "))) return")
    add(60,"initial.elapsed_us initial.yaw_avg")
    add(61,"initial.mode")
    loop(62, "j", "j initial.home[j]")
    add(63,"state->mode state->elapsed_us")
    returned(64,"state->mode")

    # Values at the ends of declarations, including both sides of the robot.
    for n, fields, *end in (
        (70,"stepping"), (71,"pitch roll"), (73,"outside state->yaw_avg g->yaw_limit"),
        (74,"steer turn outside in->y_m",75), (76,"squat t",77),
        (78,"phase t g->hz"), (79,"s move phase"), (80,"c move phase"),
        (83,"start g->delay"),(86,"remaining in->x_m g->approach",86),
        (87,"approach g->slow remaining"),(88,"decel"),(89,"drive start approach"),
        (91,"coast state->braking g->brake",92), (93,"lift start decel"),
        (96,"spring s c drive coast decel",97),
        (100,"j side"),(104,"side bend spring"),(105,"side sweep"),
        (106,"side sweep g->plant approach"),(108,"j target[j] side steer"),
        (110,"j target[j] in->yaw_rad in->gyro[2]"),
        (111,"j+1 target[j+1] roll in->gyro[0]",112),
        (115,"side bend squat"), (116,"side sweep"),
        (118,"j+2 target[j+2] bend sweep"), (119,"j+3 target[j+3] bend"),
        (120,"j+4 target[j+4] bend sweep"),(123,"gain"),
        (125,"j target[j] in->q[j] trim[j] gain"),
        (128,"balance pitch in->gyro[1] decel",129),
        (130,"ZERO_L_ANKLE target[ZERO_L_ANKLE] balance"),
        (131,"ZERO_R_ANKLE target[ZERO_R_ANKLE] balance"),
        (133,"ZERO_L_PITCH target[ZERO_L_PITCH] pitch decel"),
        (134,"ZERO_R_PITCH target[ZERO_R_PITCH] pitch decel"),
        (136,"excess pitch g->lean_limit"),
        (137,"ZERO_L_ANKLE target[ZERO_L_ANKLE] excess"),
        (138,"ZERO_R_ANKLE target[ZERO_R_ANKLE] excess"),
        (139,"ZERO_L_PITCH target[ZERO_L_PITCH] excess"),
        (140,"ZERO_R_PITCH target[ZERO_R_PITCH] excess"),
        (157,"next.elapsed_us next.yaw_avg next.braking"),
        (159,"turn"),(160,"straight"),(161,"walking"),
        (163,"t state->elapsed_us"), (167,"alpha state->last_dt_us",168),
        (169,"next.yaw_avg alpha in->yaw_rad"),
        (173,"next.braking"), (174,"next.brake_us"),
        (176,"move walking turn"),(178,"stop"),(179,"duration"),(180,"move t stop duration"),
        (184,"result.finished next.braking next.brake_us"),
        (185,"next.elapsed_us"),(186,"next.last_dt_us"),(187,"state->elapsed_us state->yaw_avg"),
        (188,"out->finished"),
    ):
        add(n, fields, *end)
    loop(98,"j","j target[j]")
    add(99,"side",action="loop")
    add(124,"j",action="loop",main=False)
    lines[143]=site(143,"",action="leave")+"; }"
    returned(147,"dt_us")
    before(147,"dt_us")

    # Direct short-circuit tests. Pointers checked before use in the source.
    before(153,"dt_us",action="test")
    replace(154,"!valid(in->q,", "("+site(154,"",action="call")+", !valid(in->q,")
    replace(154,"ZERO_JOINTS) ||", "ZERO_JOINTS)) ||")
    replace(155,"!isfinite(in->x_m)", "("+site(155,"in->x_m in->y_m in->yaw_rad",action="test")+", !isfinite(in->x_m))")
    before(182,"t move turn next.braking")
    before(183,"",action="call")
    returned(189,"out->finished")
    for start, last, close, fields in [
        (102,102,117,"stepping side"), (107,107,107,"state->braking sweep"),
        (132,132,142,"stepping"), (135,135,141,"pitch g->lean_limit"),
        (162,162,162,"state->mode gait->hz"), (164,164,170,"state->last_dt_us"),
        (171,172,175,"state->braking turn next.yaw_avg walking in->x_m"), (177,177,181,"next.braking"),
    ]:
        decision(start,fields,last)
        if start in (107,162):
            i=lines[start].index('if (yes)')+len('if (yes)')
            lines[start]=lines[start][:i]+' {'+lines[start][i:]
            add(start,"sweep" if start==107 else "gait->hz")
            lines[start]+=" }"
        lines[close]+=" }"
    return ("\n".join(lines[1:])+"\n").encode(), sites
