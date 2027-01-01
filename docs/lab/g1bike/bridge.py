"""Original Thinking Faster observers and riders over a MuJoCo/Wasm data view."""
import gc
import importlib.util
import json
import os
import sys
from types import SimpleNamespace as NS

import numpy as np
from js import ride_host

sys.path.insert(0, '/course')
# env.Ride._touch only consumes the distance. Forward the query to the actual
# MjModel/MjData; the other Python modules use no MuJoCo solvers during control.
def _distance(m, d, a, b, stop, segment):
    assert stop == .01
    return ride_host.near(int(a), int(b))

sys.modules['mujoco'] = NS(mjtGeom=NS(mjGEOM_BOX=6), mj_geomDistance=_distance)
from thinking_faster import env, rider
import rider_trace as watch


def _plain(x):
    return x.tolist() if hasattr(x, 'tolist') else float(x)


def _wire(x):
    return json.dumps(x, default=_plain, allow_nan=False, separators=(',', ':'))


def _sync(s):
    d = ride.data
    d.time = s['time']
    for attr, width in [('qpos', 1), ('qvel', 1), ('eq_active', 1), ('xpos', 3), ('cvel', 6),
                        ('xmat', 9), ('site_xpos', 3), ('ctrl', 1)]:
        a = np.array(s[attr])
        setattr(d, attr, a.reshape(-1, width) if width != 1 else a)
    pairs = iter(s['pairs'])
    d.contact = [NS(geom1=a, geom2=b) for a,b in zip(pairs, pairs)]
    d.ncon = len(d.contact)


def start(name, spec_json, params_json, tracing=True):
    global ride, program, state, path, tracing_enabled
    watch.stop()
    gc.enable()
    gc.collect()
    # Use a new namespace and remove any helper modules from the previous ride.
    for k, item in tuple(sys.modules.items()):
        if str(getattr(item, '__file__', '')).startswith('/riders/'):
            sys.modules.pop(k, None)
    sys.path[:] = [p for p in sys.path if not p.startswith('/riders/')]
    path = '/riders/' + name
    sys.path.insert(0, path)
    os.chdir(path)
    spec, params = json.loads(spec_json), json.loads(params_json)
    s = spec['settings']
    for k in ('_qadr', '_vadr', '_act', '_lo', '_hi', '_targets', '_facing', '_last_xy', 'targets'):
        s[k] = np.array(s[k])
    s['_g1_geoms'] = set(s['_g1_geoms'])
    c = spec['conditions']
    for k in ('friction', 'backpack'):
        if k in params:
            c[k] = params[k]
    c['shove'].update(force=params.get('shove_force', 0), at=params.get('shove_at', c['shove']['at']))
    c['shove'] = env.Shove(**c['shove'])
    joints = {n: NS(qposadr=[a], dofadr=[v]) for n, (a,v) in spec['joints'].items()}
    ride = object.__new__(env.Ride)
    ride.__dict__.update(s)
    ride.conditions = env.Conditions(**c)
    ride.mount = c['mount']
    ride.free = ride.mount in rider.FREE
    ride.pedaling = ride.mount in rider.PEDALING
    ride._floor, ride._next, ride.steps = 0, 0, 0
    ride._crank = joints.get('crank')
    ride.touching, ride.outcome = [], env.Outcome()
    ride.model = NS(joint=joints.__getitem__, site={'saddle': NS(id=s['_saddle'])}.__getitem__)
    ride.data = NS()
    _sync(json.loads(ride_host.snapshot()))
    entry = importlib.util.spec_from_file_location('controller', path+'/controller.py')
    program = importlib.util.module_from_spec(entry)
    entry.loader.exec_module(program)
    tracing_enabled = tracing
    if tracing:
        watch.setup(path, program, env)
        watch.begin()
    state = ride.observe()
    return _wire(state)


def tick(debug=False):
    global state
    if ride.outcome.done:
        raise StopIteration
    watch.phase('control')
    obs = json.loads(_wire(state))
    action = program.control(obs) or {}
    cmd = json.loads(_wire(dict(targets=action.get('targets') or {}, throttle=action.get('throttle'))))
    watch.phase('command')
    ride.command(cmd['targets'] or None, cmd['throttle'])
    watch.phase('physics')
    ctl = ride.data.ctrl
    latest = json.loads(ride_host.advance(_wire(ctl), float(ride.throttle)))
    _sync(latest)
    ride.touching = latest['touching']
    ride.outcome.hit_post |= bool(ride.touching)
    ride.steps += 1
    watch.phase('verdict')
    ride._check_outcome()
    trace = watch.finish() if tracing_enabled else None
    if tracing_enabled:
        watch.begin()
    state = ride.observe()
    res = dict(time=state['time'], gates=ride._next, speed=state['speed'], lean=state['lean'],
               steer=state['steer'], bearing=state['waypoint_bearing'], distance=state['waypoint_distance'],
               throttle=state['throttle'], cadence=state.get('cadence'), seated=state.get('seated'),
               outcome=state['outcome'], trace=trace)
    if tracing_enabled or debug:
        res.update(cmd=cmd, before=obs, ctrl=ctl, targets=ride.targets)
    return _wire(res)
