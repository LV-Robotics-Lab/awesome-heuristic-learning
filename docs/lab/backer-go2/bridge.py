"""Expose the subset of MuJoCo 4.2 used by the pinned Python arena."""
from types import ModuleType, SimpleNamespace
from pathlib import Path
import xml.etree.ElementTree as ET
import sys
import json
import numpy as np
import js


def model_xml():
    robot = ET.parse('/backer/go2.xml').getroot()
    field = ET.parse('/backer/arena_scene.xml').getroot()
    # Keep all physical geoms, their ordering and the explicit inertias. Meshes
    # in the visual class have collision masks (0,0). Draw those in Three.js.
    for mesh in robot.findall('asset/mesh'):
        robot.find('asset').remove(mesh)
    for geom in robot.findall(".//geom[@class='visual']"):
        del geom.attrib['mesh']
        geom.attrib.update(type='sphere', size='.001')
    for geom in field.findall('worldbody/geom'):
        geom.attrib.pop('material', None)
        robot.find('worldbody').append(geom)
    return ET.tostring(robot,encoding='unicode')


class Model:
    @classmethod
    def from_xml_path(cls, path):
        desc = json.loads(js.backerCompile(model_xml()))
        m = cls()
        # Contiguous storage for all parameters updated by apply_world.
        m.arr = np.empty(67+sum(map(len,desc['arrays'].values())), dtype=np.float64)
        at = 67
        for key, values in desc['arrays'].items():
            array = m.arr[at:at+len(values)]
            array[:] = values
            width = {'body_mass':1,'dof_frictionloss':1,'geom_quat':4,'geom_solref':2}.get(key,3)
            setattr(m,key,array.reshape(-1,width) if width>1 else array)
            at += len(values)
        m.names = [desc['bodies'],desc['geoms']]
        m.nbody = len(m.names[0])
        m.key_qpos = np.asarray(desc['key']).reshape(-1,19)
        m.opt = SimpleNamespace(timestep=.002)
        return m


class Data:
    def __init__(self,m):
        self.qpos, self.qvel = m.arr[:19],m.arr[19:37]
        self.qacc, self.ctrl = m.arr[37:55],m.arr[55:67]


def reset(m,d,k):
    assert k==0
    # No intervening reads between reset and setConst in this runner.
    js.backerStep(0,m.arr)


def forward(m,d):
    js.backerStep(1,m.arr)


def advance(m,d):
    js.backerStep(2,m.arr[:67])


api=ModuleType('mujoco')
api.MjModel,api.MjData=Model,Data
api.mjtObj=SimpleNamespace(mjOBJ_BODY=0,mjOBJ_GEOM=1)
api.mj_name2id=lambda m,k,name:m.names[k].index(name)
api.mj_resetDataKeyframe=reset
api.mj_setConst=lambda m,d:None
api.mj_forward,api.mj_step=forward,advance
sys.modules['mujoco']=api
sys.path.insert(0,'/backer')
import sim_arena as ar
import policy_frozen as policy
world=ar.Go2Sim2RealArena()


def configuration(seed):
    return ar.sample_world(seed, regime='ood_3leg' if seed >= 2000 else 'gauntlet')


def original(seed):
    return json.dumps(world.run_episode(policy,configuration(seed)))
