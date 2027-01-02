"""Adapters for the G1 model and MuJoCo 4.2. Policy code is in the pinned file."""
import io
import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace as Box
import numpy as np
from js import dingModel, dingExec, dingReset
from gravity import projected_gravity

meta = json.loads(dingModel)
sys.modules['mujoco'] = mj = ModuleType('mujoco')
mj.mjtGeom = Box(mjGEOM_SPHERE=meta['sphere'], mjGEOM_CAPSULE=meta['capsule'])
mj.mjtObj = Box(mjOBJ_XBODY=meta['xbody'])
fields = [(key,slice(*meta['slots'][key]),shape) for key,shape in meta['shapes'].items()]

class Model:
    def __init__(self):
        self.plant = False
        for key in ('nv','nq','ngeom','nu','nbody'):
            setattr(self,key,meta[key])
        for key,values in meta['arrays'].items():
            a = np.array(values, dtype=float if key in ('geom_margin','body_mass','geom_pos','geom_size','dof_M0') else int)
            if key in ('geom_pos','geom_size'):
                a.shape = (-1,3)
            if key == 'actuator_trnid':
                a.shape = (-1,2)
            setattr(self,key,a)

    def body(self,name): return Box(id=meta['bodies'].index(name))
    def joint(self,name): return Box(id=meta['joints'].index(name))
    def geom(self,name): return Box(id=meta['geoms'].index(name))
    def sensor(self,name): return Box(id=meta['sensors'].index(name))
    @staticmethod
    def from_xml_path(path):
        if str(path) != str(nominal()):
            raise ValueError('Unexpected G1 model')
        return Model()

class Contacts:
    def __init__(self,a):
        self.geom = a[:,:2].astype(int)
        self.dist = a[:,2]
        self.pos = a[:,3:6]

    def __getitem__(self,i): return Box(pos=self.pos[i])

class Data:
    def __init__(self,model):
        global next_slot
        self.id, self.model = next_slot, model
        next_slot += 1
        self.buf = np.zeros(meta['size'])
        for key,part,shape in fields:
            setattr(self,key,self.buf[part].reshape(shape))
        self.run('mj_resetData')

    def run(self,op,arg=0): dingExec(self.id,op,self.buf,int(arg))
    def sensor(self,i):
        a = self.model.sensor_adr[i]
        return Box(data=self.sensordata[a:a+self.model.sensor_dim[i]])

    @property
    def time(self): return self.clock[0]
    @time.setter
    def time(self,value): self.clock[0] = value
    @property
    def ncon(self): return int(self.count[0])
    @property
    def contact(self): return Contacts(self.contacts[:self.ncon])

def forward(m,d):
    d.margin[:] = m.geom_margin
    d.run('mj_forward',m.plant)

def jac(m,d,pos,rot,x,body):
    d.scratch[:3] = x
    d.run('mj_jac',body)
    pos[:] = d.jac[:3]
    rot[:] = d.jac[3:]

def jac_com(m,d,J,body):
    d.run('mj_jacSubtreeCom',body)
    J[:] = d.jac[:3]

def rne(m,d,flag,v):
    d.run('mj_rne',flag)
    v[:] = d.scratch

def contact_force(m,d,i,f):
    d.run('mj_contactForce',i)
    f[:] = d.scratch[:6]

def velocity(m,d,kind,body,v,local):
    assert kind == meta['xbody'] and local == 0
    d.run('mj_objectVelocity',body)
    v[:] = d.scratch[:6]

def quaternion(op,z,a,b):
    quat.scratch[:4],quat.scratch[4:8] = a,b
    quat.run(op)
    z[:] = quat.scratch[:len(z)]

def normalize(q):
    n = np.linalg.norm(q)
    q /= n
    return n

mj.MjModel = Model
mj.MjData = Data
mj.mj_forward = forward
mj.mj_jac = jac
mj.mj_jacSubtreeCom = jac_com
mj.mj_rne = rne
mj.mj_contactForce = contact_force
mj.mj_objectVelocity = velocity
mj.mju_mulQuat = lambda z,a,b: quaternion('mju_mulQuat',z,a,b)
mj.mju_subQuat = lambda z,a,b: quaternion('mju_subQuat',z,a,b)
mj.mju_normalize4 = normalize
for name in ('mj_kinematics','mj_comPos','mj_comVel','mj_subtreeVel','mj_resetData','mj_step'):
    setattr(mj,name,lambda m,d,op=name: d.run(op))

# The desktop environment compiles an MJCF file from Unitree meshes. pack.py
# performs this stage ahead of time. The numerical clip never leaves this worker.
def nominal(rig='inspire_no_boom'):
    if rig != 'inspire_no_boom':
        raise ValueError(rig)
    return Path('/project/g1_unitree_nominal_inspire_no_boom.xml')

def unused(*args,**kwargs):
    raise RuntimeError('The gallery uses only the packaged Inspire rig')

def plant(rig,perturb):
    assert not perturb.extra_torso_mass_kg
    m = Model.from_xml_path(nominal(rig))
    m.plant = True
    return m

sys.modules['hl_g1_wbc.assets'] = Box(clip_path=unused,nominal_cache_dir=lambda:nominal().parent,unitree_g1_scene_xml=unused)
sys.modules['hl_g1_wbc.compat.core'] = Box(projected_gravity=projected_gravity)
sys.modules['hl_g1_wbc.compat.inspire_hand'] = Box(add_inspire_hands=unused)
sys.modules['hl_g1_wbc.compat.waist_coupling'] = Box(add_waist_coupling=unused)
from benchmark import sim_env as env,contract
from benchmark.evaluator import STAGE_B_GRID
env.get_nominal_xml_path = nominal
env._episode_model = plant
from policy_mimic_s0_real_v2 import PolicyS0
