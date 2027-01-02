"""Instrument selected completed statements in Track C. The native check runs without probes."""
import inspect
import textwrap
from collections import Counter
from functools import wraps
from benchmark import evaluator
import policy_mimic_s0_real_v2 as program

stack, paths, calls, environments = [], {}, [], []
def code(key):
    return paths.setdefault(key,len(paths))

def enter(name):
    stack.append(name)
    path = code(' › '.join(stack))
    if planning:
        counts[path] += 1
    elif calls and calls[-1][0] == path:
        calls[-1][1] += 1
    else:
        calls.append([path,1])

def wrap(obj,key,label=None):
    fn = getattr(obj,key)
    @wraps(fn)
    def call(*args,**kwargs):
        enter(label or fn.__qualname__)
        try:
            return fn(*args,**kwargs)
        finally:
            stack.pop()
    setattr(obj,key,call)

def traced(fn,stops):
    """Use the original body. A suspended generator preserves all local variables."""
    source,base = inspect.getsourcelines(fn)
    text = []
    for n,line in enumerate(textwrap.dedent(''.join(source)).splitlines(),base):
        if fn is evaluator._episode and n in (344,349):
            assert '= controller.step(obs)' in line or '= env.step(cmd)' in line
            line = line.replace(' = ',' = yield from ',1)
        text.append(line)
        if n in stops:
            tag,expr = stops[n]
            prefix = line[:len(line)-len(line.lstrip())]
            text.append(prefix+f'yield _stop({tag},{expr})')
    scope = dict(fn.__globals__,_stop=capture,command=command,initial=initial,
                 observed=observed,result=result,watch=0)
    environments.append(scope)
    exec('\n'.join(text),scope)
    producer = scope[fn.__name__]
    @wraps(fn)
    def run(*a,**kw):
        enter(fn.__qualname__)
        try:
            return (yield from producer(*a,**kw))
        finally:
            stack.pop()
    return run

def command(c):
    return np.concatenate((c.q_des,c.dq_des,c.kp,c.kd,c.tau_ff)).tolist()

def initial(plant,controller):
    global current,control,planning
    current,control,planning = plant,controller,False
    calls.extend([[k,v] for k,v in counts.items()])
    return [plant.data.qpos.tolist(),len(controller.ref),controller.ref.shape[1],controller.mass]

def observed(o):
    return [o.t_s,o.ref_frame_idx,o.frame_idx,o.q29[watch],o.dq29[watch],
            o.ref_q[0,watch],*o.imu_gyro_b]

def result(row):
    return [row['t_s'],row['frame_idx'],row['mpjpe_mm'],row['tilt_err_deg'],row['q_mae_rad'],
            row['fail_reason'],row['root_xy_err_m'],row['max_vfrac'],current.done]

def capture(pos,*values):
    packet=[pos,code(' › '.join(stack)),calls.copy(),values]
    calls.clear()
    return packet

def hook():
    for key in ('reset','plan','footsteps','retarget','clear_hands','geometry','clearance',
                'update_sensors','estimate','get_state_estimate'):
        wrap(PolicyS0,key)
    for key in ('preview','project_landings','schedule'):
        wrap(program,key)
    for key in ('__init__','reset','observe','place_on_ground','_sample_sensors','_reference_fk',
                '_contact_metrics','_hand_self_pen_mm','_telemetry'):
        wrap(env.G2DanceEnv,key)
    wrap(env,'clamp_motor_cmd')
    for key in vars(mj):
        if key.startswith(('mj_','mju_')):
            wrap(mj,key,'mj.'+key)
    PolicyS0.step=traced(PolicyS0.step,{
        631:(3,'f,ref[watch]'),
        637:(4,'d.qpos[7+watch],d.qvel[6+watch]'),
        638:(5,'feet[0,2],feet[1,2]'),
        643:(6,'k,self.J[k,2,6+6*k+3]'),
        644:(7,'self.z,self.vel[0],self.vel[1]'),
        665:(8,'*self.capture'),
        674:(9,'blend'),
        685:(10,'share,force[2]'),
        709:(11,'self.bias[6+watch]'),
        726:(12,'k,tau[watch]'),
        750:(13,'pd[watch],q[watch]'),
        767:(14,'*tau[w]'),
        780:(15,'j,scale[j]')
    })
    env.G2DanceEnv.step=traced(env.G2DanceEnv.step,{
        497:(17,'self._pending[-1][0],len(self._pending)'),
        509:(18,'force[0],force[1]'),
        511:(19,'self.cur_ms,self._active.q_des[watch]'),
        520:(20,'self.cur_ms,d.ctrl[self.act_idx[watch]]'),
        521:(21,'self.cur_ms+1,d.qpos.tolist(),d.actuator_force[self.act_idx[watch]]'),
        540:(22,'self._sensors[3][watch],self._sensors[4][watch]'),
        543:(23,'*result(row),row["joint_torques"].tolist()')
    })
    return traced(evaluator._episode,{
        334:(1,'*initial(env,controller)'),
        342:(2,'*observed(obs)'),
        344:(16,'command(cmd)'),
        349:(24,'*result(truth)')
    })

episode=hook()
stream = None
def start(clip,case):
    global next_slot,quat,stream,planning,counts,watch,active_clip
    if stream is not None:
        stream.close()
    paths.clear()
    stack.clear()
    calls.clear()
    counts,planning = Counter(),True
    case_data = dict(STAGE_B_GRID,nominal=env.G2PerturbConfig())[case]
    assert not case_data.extra_torso_mass_kg
    dingReset(case_data.mu)
    next_slot = 0
    quat = Data(Model())
    active_clip = env.load_dance_clip(clip)
    watch = 22 if len(active_clip['joint_pos']) == 150 else 9
    for scope in environments:
        scope['watch']=watch
    stream = episode(PolicyS0(),'inspire_no_boom',active_clip,case,case_data,len(active_clip['joint_pos']),[],False)
    return json.dumps(dict(frames=len(active_clip['joint_pos']),watch=watch,
                           starts=active_clip['segment_start'].tolist(),segments=active_clip['segment_names'].tolist()))

def advance(count,cycles):
    seq=[]
    before=len(paths)
    for _ in range(count):
        row=next(stream)
        seq.append(row)
        if row[0]==1:
            break
        if row[0]==24:
            if row[3][5] or row[3][-1]:
                break
            if cycles:
                cycles-=1
                if cycles==0:
                    break
    return json.dumps([seq,list(paths)[before:]],allow_nan=False)

def references():
    # These data are available only to the drawing layer. They never enter mj_step.
    d=active_clip
    q=np.column_stack([d['root_pos'],d['root_quat_wxyz'],d['joint_pos']])
    q[:,2]+=current.place_dz
    return q
