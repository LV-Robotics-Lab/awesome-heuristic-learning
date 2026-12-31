"""Test-only comparisons. The gallery cannot load this script or these arrays."""
import hashlib

from js import pp_pose


def sha(x):
    return hashlib.sha256(np.asarray(x, dtype="<f8").tobytes()).hexdigest()


def fields():
    d = env.data
    out = [d.qpos, d.qvel]
    if meta.key == "reach":
        out.extend((d.body("fingertip").xpos, d.body("target").xpos))
    elif meta.key == "ant":
        out.extend((d.body("torso").xpos, d.cfrc_ext.ravel()))
    elif meta.key == "double":
        out.append(d.site_xpos[0])
    return out


def channels(state, poses):
    out = [state, *fields()]
    if poses:
        out.append(np.asarray(pp_pose().to_py()))
    return np.concatenate(out)


def advance(rep, seed, poses, stride, width):
    # Same episode, real + line-instrumented policies and Gym methods. Do not
    # record stacks or convert each pause to JSON for the bulk comparison.
    begin(rep,seed,False)
    states = np.zeros((meta.cap+1,stride))
    for tag in current.events:
        if tag == "reset":
            states[0,:width] = channels(current.state,poses)
        elif tag == "total":
            n = current.count
            states[n-1,width:width+meta.nu] = current.u
            states[n-1,-4:] = (current.m, current.gym, current.end, current.limit)
            states[n,:width] = channels(current.state,poses)
    assert current.done and 0 < current.count <= meta.cap
    return states[:current.count+1]


def countercheck(rep, states):
    # Separate act() instance, driven solely by the native input arrays.
    # This check never advances MuJoCo or supplies anything to advance().
    policy = programs[rep][0]()
    used = fields()
    actions = np.empty((len(states),meta.nu))
    for t,x in enumerate(states):
        k = meta.nobs
        for dest in used:
            dest[:] = x[k:k+dest.size]
            k += dest.size
        inp = Observation()
        inp.fill_from_env(env, x[:meta.nobs])
        actions[t,:] = policy.act(inp)
    return actions


def peak(a):
    return float(np.max(np.abs(a)))


def first(delta):
    # 1-based controls, -1 denotes none.
    diff = np.nonzero(np.any(delta != 0,axis=1))[0]
    return int(diff[0])+1 if len(diff) else -1


def compare(header, buf):
    ref = SimpleNamespace(**json.loads(header))
    width = ref.width
    stride = width+meta.nu+4
    n = int(ref.steps)
    # Independent closed loop always completes before any reference state
    # or action is read. The next episode calls reset(seed=...) again.
    actual = advance(ref.rep,ref.seed,ref.poses,stride,width)
    assert np.all(np.isfinite(actual))
    expected = np.frombuffer(buf.to_py(),dtype="<f8")
    assert len(expected) == n*stride+width
    expected = np.pad(expected,(0,stride-width)).reshape(-1,stride)
    a = actual[:-1,width:width+meta.nu]
    b = expected[:-1,width:width+meta.nu]
    assert sha(b) == ref.actions_sha256
    assert sha(expected[0,:meta.nobs]) == ref.start_sha256
    equal_inputs = countercheck(ref.rep,expected[:-1,:width])
    assert np.all(np.isfinite(equal_inputs))
    same_delta = equal_inputs-b
    steps = min(len(a),len(b))
    act_delta = a[:steps]-b[:steps]
    d = actual[:steps+1,:width]-expected[:steps+1,:width]
    reward_delta = actual[:steps,-4:-2]-expected[:steps,-4:-2]
    geom = (12*meta.ngeom+3*meta.njnt) if ref.poses else 0
    q = meta.nobs
    row = dict(task=ref.task,seed=ref.seed,round=ref.rep,steps=current.count,
               end=int(current.end),limit=int(current.limit),score=current.score,gym_score=current.gym_score,
               max_step_delta=peak(actual[:-1,-4]-actual[:-1,-3]),
               start_sha256=sha(actual[0,:q]),actions_sha256=sha(a),
               start_abs=peak(d[0,:width-geom]),obs_abs=peak(d[:,:q]),qpos_abs=peak(d[:,q:q+meta.nq]),
               qvel_abs=peak(d[:,q+meta.nq:q+meta.nq+meta.nv]),full_abs=peak(d[:,:width-geom]),
               geom_abs=peak(d[:,-geom:]) if geom else None,command_abs=peak(act_delta),
               first_command=first(act_delta),reward_abs=peak(reward_delta),
               native_input_abs=peak(same_delta),native_input_first=first(same_delta),
               native_input_exact=int(np.sum(np.all(same_delta==0,axis=1))),
               native_input_sha256=sha(equal_inputs))
    return json.dumps(row,allow_nan=False)
