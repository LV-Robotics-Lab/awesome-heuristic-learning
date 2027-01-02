"""Record private, lossless checkpoints from the upstream simulator.

Use the author's environment and launch script documented in README.md. The
recording contains restricted upstream files. Keep the run outside the site.
"""
import json
import os
from pathlib import Path
import runpy
import sys

import mujoco as mj
import numpy as np

out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
root = Path(os.environ['INTEG_TREE']).resolve()
sys.argv = [str(root/'tools/jx4/bench.py'), str(root/'layouts/flat60_desk_dropoff_demo.json'), '0', str(out), '--trace']

import run
import plant
import layout_domain
import pilot_seat as seat
import friction_world
import assess

original_init = plant.Plant.__init__
original_apply = plant.DriveServo.apply
original_step = mj.mj_step
original_xml = layout_domain.ET.tostring
original_feed = seat.feed_heights
original_move = seat.PilotSeat.move
original_prove = seat.PilotSeat.prove
model_fields = ['actuator_biasprm', 'actuator_forcerange', 'actuator_gainprm',
                'body_gravcomp', 'geom_condim', 'geom_friction', 'geom_priority',
                'geom_solimp', 'geom_solref', 'jnt_solref', 'eq_data',
                'body_pos','body_quat','geom_contype','geom_conaffinity']
state_sig = mj.mjtState.mjSTATE_INTEGRATION
robot = None
next_time = 0
pending = None
rows, native, phases, patches, feeds, moves, proofs = [], [], [], [], [], [], []
report = {}

def default(x):
    if hasattr(x,'tolist'):
        return x.tolist()
    return str(x)

def xml(*args,**kwargs):
    x = original_xml(*args, **kwargs)
    if robot is None and isinstance(x,str) and x.startswith('<mujoco'):
        (out/'case.xml').write_text(x)
    return x

def initialize(s,*args,**kwargs):
    global robot, next_time, base
    original_init(s,*args,**kwargs)
    robot = s
    m, d, drv = s.model, s.data, s.drive
    next_time = float(d.time)+.04
    report.update(t0=d.time, period=drv.period, ff=drv.ff, act=drv.act, qadr=drv.qadr,
                  integrator=drv.integrator, range=drv.range, flim=drv.flim,
                  table=s.table, fixture=s.fixture['rotary'], nstate=mj.mj_stateSize(m,state_sig),
                  native=drv._native_drive is not None, sig=int(state_sig))
    base = mj.MjModel.from_xml_path(str(out/'case.xml'))
    print('CAPTURE',report['nstate'], report['native'],flush=True)

def apply(s, d):
    global pending, next_time
    if robot is not None and d is robot.data and d.time+s.m.opt.timestep >= next_time - 1e-7:
        next_time += .04
        pending = np.hstack([s.start, s.goal, s.t0, s.offset, d.actuator_force[s.act]])
    return original_apply(s,d)

def step(m,d,*args,**kwargs):
    global pending
    if pending is None or d is not robot.data:
        return original_step(m,d,*args,**kwargs)
    # mjSTATE_INTEGRATION includes ctrl. Clear the channels to be predicted.
    ctrl=d.ctrl[robot.drive.act].copy()
    d.ctrl[robot.drive.act]=0
    state=np.empty(report['nstate'])
    mj.mj_getState(m,d,state,state_sig)
    d.ctrl[robot.drive.act]=ctrl
    i=len(rows)
    diff={}
    for field in model_fields:
        a,b=getattr(m,field).ravel(),getattr(base,field).ravel()
        indices=np.flatnonzero(a!=b)
        if len(indices):
            diff[field]=[indices,a[indices]]
            b[indices]=a[indices]
    if diff:
        patches.append((i,diff))
    phase=robot.audit.stage
    if not phases or phases[-1][1]!=phase:
        phases.append((i,phase))
    rows.append(np.hstack([d.time, m.opt.timestep,m.opt.noslip_iterations,pending,state]))
    pending=None
    result=original_step(m,d,*args,**kwargs)
    native.append(np.r_[ctrl,d.qpos,d.qvel,d.ncon])
    return result

def feed(g,s,residual_m,vision_noise_m,attempt):
    result=original_feed(g,s,residual_m,vision_noise_m,attempt)
    feeds.append(dict(t=robot.data.time,g=vars(g),
                      support={k:getattr(s,k) for k in ('gap','pilot_height','obstacle_height','shank_start','release_curve')},
                      residual_m=residual_m,vision_noise_m=vision_noise_m,attempt=attempt,heights=result,
                      env=os.getenv('COAP_CENTER_SOFT_DROP'),trim=seat.TRIM_ROOM,corr=seat.CORRECTION_ROOM,
                      released=seat.cv.RELEASED_H_MM, hold=seat.cv.ROTARY_HOLD_M,track=seat.cv.TRACK_STOP_MM,pre=seat.cv.PRE_M))
    return result

def move(s,*args,**kwargs):
    t=robot.data.time
    result=original_move(s,*args,**kwargs)
    if kwargs.get('guard'):
        moves.append(dict(t=t,end=robot.data.time,label=args[2],tr=result[0],actual=result[1],
                          H=s.seat.H,Fe=s.seat.Fe,axis=s.seat.Fe[:3,2],dp=s.free.dp,target=args[0]))
    return result

def prove(s,tr):
    result=original_prove(s,tr)
    proofs.append(dict(t=robot.data.time,tr=tr,result=result))
    return result

# Keep observed task inputs separate from the code that consumes them.
# The exit hooks only read locals and never alter an upstream decision.
def collect(code, offset, value):
    a = sys._getframe(1).f_locals
    if code is original_prove.__code__:
        report['proof_input'] = {k:a[k] for k in ('T','reaction','fit','ok','soft_contact')}
    elif code is friction_world.physical_check_iw005.__code__ and a['name']=='rotary':
        report['seat_input'] = {k:a[k] for k in ('rule','mt','roles','other','moved','metal_mm','held','why')}
        report['seat_input'].update(ref={k:a['ref'][k] for k in ('carriers','envelope')},
                                    metal_limit=a['world'].p['metal_pen_tol_mm'])
    elif code is assess.assess.__code__:
        report['score_input']=dict(footprint=a['on_desk'],desk_rest=a['PART'].desk_rest,radius=a['PART'].radius,
                                   rotary_radius=a['ROTARY_RADIUS'],world=assess.WORLD,
                                   fixture=robot.fixture['rotary'].copy(),table=robot.table.copy(),
                                   entered=a['entered'],desk=a['DESK'].__geo_interface__)
    elif code is seat.endpoint.__code__ and sys._getframe(2).f_code is seat.PilotSeat.advance.__code__:
        moves[-1]['cmd']=value[1].copy()

mon=sys.monitoring
monitor_id=next(i for i in range(5,-1,-1) if mon.get_tool(i) is None)
mon.use_tool_id(monitor_id,'trace observations')
mon.register_callback(monitor_id,mon.events.PY_RETURN,collect)
for fn in (original_prove, friction_world.physical_check_iw005, assess.assess, seat.endpoint):
    mon.set_local_events(monitor_id,fn.__code__,mon.events.PY_RETURN)

layout_domain.ET.tostring=xml
plant.Plant.__init__=initialize
plant.DriveServo.apply=apply
mj.mj_step=step
seat.feed_heights=feed
seat.PilotSeat.move=move
seat.PilotSeat.prove=prove
try:
    runpy.run_path(sys.argv[0],run_name='__main__')
finally:
    report.update(phases=phases,patches=patches,feeds=feeds,moves=moves,proofs=proofs)
    (out/'capture.json').write_text(json.dumps(report,default=default))
    np.asarray(native,dtype='<f8').tofile(out/'expected.bin')
    np.savez_compressed(out/'capture.npz',samples=np.array(rows),native=np.array(native))
    print('captured',len(rows),'checkpoints',len(patches),'switches',len(feeds),'feeds',flush=True)
