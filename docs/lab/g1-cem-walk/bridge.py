"""Python bindings for the fixed G1 worker. No policy, fitted weights or reference scores here."""
import json
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace as NS
import numpy as np
import scipy
import cem_io

ROOT = Path('/cem')
SOURCE = ROOT/'demos'/'g1_heuristic_walk'
INFO = json.loads((ROOT/'model.json').read_text())
LANE = 0


class Model:
    @classmethod
    def from_xml_path(cls, path):
        if path != '/cem/unitree_robots/g1/scene.xml':
            raise ValueError(path)
        m = cls()
        m.opt = NS(timestep=INFO['timestep'])
        for key in ('nq','nv','nu','ngeom','nbody'):
            setattr(m, key, INFO[key])
        for key, values in INFO['fields'].items():
            count = m.nu if key.startswith('actuator_') else len(INFO['fields']['jnt_type']) if key.startswith('jnt_') else m.ngeom
            a = np.asarray(values).reshape(count, -1)
            setattr(m, key, a.ravel() if a.shape[1] == 1 else a)
        return m

    def joint(self, name):
        j = INFO['names']['joint'][name]
        return NS(id=j,type=[self.jnt_type[j]],qposadr=[self.jnt_qposadr[j]],dofadr=[self.jnt_dofadr[j]])

    def actuator(self, name):
        return NS(id=INFO['names']['actuator'][name])

    def geom(self, name):
        return NS(id=INFO['names']['geom'][name])

    def body(self, name):
        return NS(id=INFO['names']['body'][name])


class Data:
    def __init__(self, model):
        self.lane = LANE
        self.ctrl = np.zeros(model.nu)

    def sync(self, model, mode, data=None):
        a = np.asarray(cem_io.move(self.lane, mode, data).to_py())
        self.time, self.ncon = float(a[0]), int(a[1])
        b, c = 2 + model.nq, 2 + model.nq + model.nv
        n = model.nbody*3
        self.qpos, self.qvel = a[2:b], a[b:c]
        self.xpos = a[c:c+n].reshape(-1, 3)
        self.cvel = a[c+n:c+3*n].reshape(-1, 6)
        self.subtree_com = a[c+3*n:c+4*n].reshape(-1, 3)
        self.contact = [NS(geom=(int(r[0]),int(r[1])),pos=r[2:5],wr=r[5:]) for r in a[c+4*n:].reshape(-1, 11)]


def mj_resetData(m, d):
    d.ctrl.fill(0.)
    d.sync(m, 0)


def mj_forward(m, d):
    d.sync(m, 1, np.concatenate((d.qpos,d.qvel)))


def mj_step(m, d):
    d.sync(m, 2, d.ctrl)


def mj_contactForce(m, d, i, out):
    # Cached when transferring this exact solver state. The Python code reads it by contact index.
    out[:] = d.contact[i].wr


module = sys.modules['mujoco'] = ModuleType('mujoco')
module.__dict__.update(MjModel=Model, MjData=Data, mjtJoint=NS(mjJNT_FREE=0),
                       mjtTrn=NS(mjTRN_JOINT=0), mjtGain=NS(mjGAIN_FIXED=0), mjtBias=NS(mjBIAS_NONE=0),
                       mj_resetData=mj_resetData, mj_forward=mj_forward, mj_step=mj_step, mj_contactForce=mj_contactForce)
sys.path.insert(0, str(SOURCE))
import evaluate, simulation, controller, baseline, model

selection, selection_sha = evaluate.load_frozen(SOURCE/'artifacts'/'selected.json')
holdout = list(evaluate.held_out_states())
evaluate.validate_holdout(holdout)
starts = [model.NOMINAL, *holdout]
robot = model.Robot()
episodes = []
finished = [False, False]


# Pair the upstream Episode.step calls before returning each frame to the renderer.
# The extra endpoint pass is identical in order to simulation.run.
def finish(episode, reached_end):
    if reached_end:
        d = episode.data
        mj_forward(robot.model, d)
        refreshed = robot.contacts(d, measure_slip=False)
        episode.check_fall(refreshed[2])
    result = episode.result()
    return json.dumps(dict(metrics=result, passed=evaluate.check(result)), allow_nan=False)


monitor = sys.monitoring
events = monitor.events
tool = 4
monitor.use_tool_id(tool,'g1-contact-trace')
catalog, refs = [], {}
active = None


def listen(fn, lines=True):
    code = fn.__code__
    if len(catalog) >= 64 or max(q[2] or 0 for q in code.co_lines()) > 255:
        raise ValueError('Probe encoding overflow')
    refs[code] = len(catalog) << 8
    catalog.append([Path(code.co_filename).name, code.co_qualname, code.co_firstlineno])
    monitor.set_local_events(tool, code, events.PY_START | events.PY_RETURN | (events.LINE if lines else 0))


def call(code, offset):
    if active is not None:
        active['seq'].append(0x4000 | refs[code])


def line(code, n):
    if active is not None:
        active['seq'].append(refs[code] | n)


def leave(code, offset, result):
    if active is None:
        return
    active['seq'].append(0x8000 | refs[code])
    name = code.co_qualname
    if name == 'body_motion':
        active['body'] = [float(x) for x in result]
    elif name == 'Robot.contacts' and 'force' not in active:
        active['force'] = list(map(float, result[0]))
        active['slip'] = list(map(float, result[1]))
    elif name == 'Controller.control':
        values = sys._getframe(1).f_locals
        active['scale'] = float(values['contact_scale'])
        active['swing'] = int(values['side'])
        active['rising'] = bool(values['rising'])
        active['blend'] = [float(values['stance_load']),float(values['swing_load'])]
    elif name == 'Foot.update':
        values = sys._getframe(1).f_locals
        foot = values['self']
        t = values['t']
        evidence = result or foot.landing
        # Keep the actual landing tests and preserve the rejected touchdown sample.
        air = evidence['air_s'] if evidence else values.get('air_s',0. if foot.was_loaded else t - foot.liftoff_t)
        advance = evidence['advance_m'] if evidence else values.get('advance',values['x'] - foot.liftoff_x)
        hold = t - evidence['time_s'] if evidence else 0.
        active['feet'].append([bool(foot.was_loaded),float(foot.lift),float(air),float(advance),float(hold),
                               bool(result),bool(foot.landing),'air_s' in values])
    elif name == 'Robot.torques':
        values = sys._getframe(1).f_locals
        active['knee'] = [float(values['data'].qpos[robot.qpos[3]]),float(values['target'][3]),
                          float(values['torque'][3]),float(values['data'].ctrl[robot.actuators[3]])]


monitor.register_callback(tool, events.PY_START, call)
monitor.register_callback(tool, events.LINE, line)
monitor.register_callback(tool, events.PY_RETURN, leave)
for f in (model.Robot.reset,model.Robot.contacts,model.Robot.torques,
          simulation.Episode.__init__,simulation.Episode.step,simulation.Episode.check_fall,
          simulation.Foot.__init__,simulation.Foot.update,baseline.Baseline.__init__,baseline.Baseline.control,
          baseline.Baseline.targets,baseline.body_motion,baseline.unit,controller.Controller.__init__,
          controller.Controller.control,simulation.Episode.result,evaluate.check,finish):
    listen(f)
for f in (mj_step,mj_contactForce,mj_forward,mj_resetData):
    listen(f, False)


def introduction():
    return json.dumps(dict(starts=starts,catalog=catalog,sha=selection_sha,versions=[sys.version.split()[0],
                      np.__version__,scipy.__version__],feet=robot.foot_body,load=simulation.LOAD,origin=model.START_XYZ))


def collect(episode):
    global active
    data = active
    active = None
    data['seq'] = np.asarray(data['seq'],dtype=np.uint16)
    data.update(phase=float(episode.policy.phase),time=episode.time,
                dx=float(episode.data.qpos[0]-episode.origin[0]),dy=float(episode.data.qpos[1]-episode.origin[1]),
                count=len(episode.landings),swaps=episode.alternating,
                slipTotal=float(sum(foot.slip for foot in episode.feet)))
    return data


def reset(index):
    global LANE, active
    episodes.clear()
    finished[:] = [False,False]
    pair = []
    for LANE in (0,1):
        active = dict(seq=[],feet=[])
        agent = baseline.Baseline(robot) if LANE == 0 else controller.Controller(robot,selection['params'])
        episode = simulation.Episode(robot,agent,starts[index])
        episodes.append(episode)
        pair.append(collect(episode))
    if not (np.array_equal(episodes[0].data.qpos,episodes[1].data.qpos) and
            np.array_equal(episodes[0].data.qvel,episodes[1].data.qvel)):
        raise ValueError('Paired starts differ')
    return pair


def advance(tick):
    global active
    pair = []
    for i,e in enumerate(episodes):
        if finished[i]:
            pair.append(None)
            continue
        active = dict(seq=[],feet=[])
        advanced = e.step()
        if not advanced or tick == 5000:
            finished[i] = True
            active['report'] = finish(e,advanced)
        pair.append(collect(e))
    return pair
