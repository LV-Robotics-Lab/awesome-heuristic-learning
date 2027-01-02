"""Attach read-only probes to pinned lines. Keep the original functions for parity checks."""
from textwrap import dedent
import inspect

rows = []


def record(line, *values):
    rows.append((line, *values))


def instrument(fn, probes):
    lines, base = inspect.getsourcelines(fn)
    buf = []
    for index, line in enumerate(dedent(''.join(lines)).splitlines(), base):
        buf.append(line)
        if index in probes:
            pad = line[:len(line)-len(line.lstrip())]
            buf.append(pad+probes[index])
    env = dict(fn.__globals__, record=record)
    exec('\n'.join(buf), env)
    return env[fn.__name__]


# Probe only after a statement has completed. The alternate stance/swing and
# three-leg paths are mutually exclusive. Each IK call emits its own row.
traced_policy = SimpleNamespace(
    init_state=policy.init_state,
    step_policy=instrument(policy.step_policy, {
        78:'record(78,roll_r,pitch_r,yaw_r)',
        81:'record(81,roll,pitch,yaw)',
        102:'record(102,leg,*p_rel)',
        114:'record(114,dead,st["phase"])',
        116:'record(116,wz_des)',
        150:'record(150,leg,*q_des[3*leg:3*leg+3])',
        158:'record(158,vx_e,vy_kin,len(vs))',
        168:'record(168,vy_e)',
        172:'record(172,st["y_cross"])',
        175:'record(175,wz_des)',
        181:'record(181,st["phase"],freq)',
        217:'record(217,leg,*tl)',
        228:'record(228,leg,pz)',
        232:'record(232,leg,*q_des[3*leg:3*leg+3])',
    }))
stream = instrument(ar.Go2Sim2RealArena.run_episode, {
    349:'yield ("initial",d.qpos.tolist())',
    389:'record(389,dvx*cy_k-dvy*sy_k,dvx*sy_k+dvy*cy_k,dvz)',
    395:'record(395,dvx*cy_k-dvy*sy_k,dvx*sy_k+dvy*cy_k,dvz)',
    416:'record(416,vx_cmd,yaw_target)',
    433:'record(433,t-delayed_obs["t"])',
    442:'record(442,cmd_latest[0][0],cmd_latest[2][0])',
    466:'record(466,*tau_applied[3:6])',
    468:'record(468,*tau_applied[:3])',
    469:'record(469,t+dt_phys)',
    472:'record(472,roll,pitch,yaw)',
    486:'record(486,path_x,y_err_ref,yaw_err)\n        yield (step,d.qpos.tolist())',
})


def begin(seed):
    global steps
    cfg = configuration(seed)
    rows.clear()
    steps = stream(world,traced_policy,cfg)
    tag, qpos = next(steps)
    assert tag == 'initial'
    return json.dumps(dict(q=qpos,mu=cfg.friction_mu,payload=cfg.payload_kg,delay=2*cfg.delay_steps))


def advance_trace():
    rows.clear()
    try:
        step, qpos = next(steps)
        return json.dumps(dict(step=step,q=qpos,rows=rows))
    except StopIteration as end:
        report=end.value
        del report['telemetry_tail']
        return json.dumps(dict(result=report))
