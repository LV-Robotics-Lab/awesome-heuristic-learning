"""Bundle the two robot descriptions, original dance, sensor and servo programs.
The 39 visual meshes are checked against the shared Pollen manifest separately.
"""
import argparse
import gzip
import hashlib
import inspect
import json
from pathlib import Path
from xml.etree import ElementTree as ET

import numpy as np
import mujoco
from native import PINS,upstream


def compact(v):
    def array(x):
        if isinstance(x,(np.ndarray,np.generic)): return x.tolist()
        raise TypeError(type(x))
    return json.dumps(v,default=array,ensure_ascii=False,allow_nan=False,separators=(',',':'))


def values(v):
    return ' '.join(map(str,map(float,v)))


def robot_xml(folder,file,m):
    root=ET.parse(folder/file).getroot()
    inc=root.find('include')
    robot=ET.parse(folder/inc.get('file')).getroot()
    root.remove(inc)
    root[:0]=list(robot)
    for i,act in enumerate(root.findall('actuator/position')):
        n=act.get('joint')
        act.tag='motor'
        act.set('ctrllimited','false')
        act.set('ctrlrange',values(m.actuator_ctrlrange[i]))
        act.set('forcelimited','true')
        act.set('forcerange',values(m.actuator_forcerange[i]))
        act.set('gear',values(m.actuator_gear[i]))
        for j in root.findall(f".//joint[@name='{n}']"):
            for k,v in [('damping','0'),('frictionloss','0'),('solreffriction','-50000 -200'),('solimpfriction','0.99 0.9999 0.001 0.5 2')]:
                j.set(k,v)
    xml=ET.tostring(root,encoding='unicode')
    assets={p.name:p.read_bytes() for p in (folder/'assets').glob('*.stl')}
    v=mujoco.MjModel.from_xml_string(xml,assets)
    v.opt.timestep=m.opt.timestep
    v.dof_armature[:]=m.dof_armature
    mujoco.mj_setConst(v,mujoco.MjData(v))
    diffs=[]
    arrays=0
    for name in dir(m):
        if name.startswith('_'):continue
        a=getattr(m,name)
        if not isinstance(a,np.ndarray): continue
        arrays+=1
        b=getattr(v,name)
        if not np.array_equal(a,b,equal_nan=True):
            diffs.append((name,a.shape,b.shape))
    if diffs:raise ValueError(('model diverged',diffs))
    print(file,arrays,'matching arrays')
    return xml


def world(sim,file):
    m,d,b,bam_names,_=sim.load(file)
    names={k:[getattr(m,k)(i).name for i in range(n)] for k,n in [('body',m.nbody),('joint',m.njnt),('actuator',m.nu),('sensor',m.nsensor)]}
    arrays=sim.VARIED+('geom_bodyid','actuator_trnid','jnt_qposadr','jnt_dofadr','sensor_adr','sensor_dim','jnt_range')
    bridge=['qpos','qvel','xpos','xquat','xmat','sensordata','qfrc_bias','qfrc_constraint','qfrc_actuator']
    return {
        'xml':robot_xml(sim.MODEL,file,m),
        'motorNames':bam_names,'names':names,'nbody':m.nbody,'nu':m.nu,'nv':m.nv,
        'model':{key:getattr(m,key) for key in arrays},'timestep':m.opt.timestep,
        'shape':[(k,getattr(d,k).size,getattr(d,k).shape) for k in bridge],
        'bam':{k:v for k,v in vars(b).items() if k not in ('model','mujoco_model','mujoco_data','dofs','dof_to_q_target')},
        'arrays':[k for k,v in vars(b).items() if isinstance(v,np.ndarray)],
        'gear':{k:v for k,v in vars(b.model).items() if isinstance(v,(float,int,str,bool))},
        'params':{k:v.value for k,v in b.model.get_parameters().items()},
        'motor':{k:v for k,v in vars(b.model.actuator).items() if k in ('vin','kp','error_gain','max_pwm','max_current')},
    }


def pack(a):
    run=upstream(a.project)
    import sim
    worlds={file:world(sim,file) for file in ['scene.xml','scene_backlash.xml']}
    b=sim.load('scene.xml')[2]
    motors='from __future__ import annotations\nimport numpy as np\nimport mujoco\n'
    for name,methods in [('Gear',[b.model.compute_frictions]),('Motor',[b.model.actuator.compute_control,b.model.actuator.compute_torque]),
                         ('Backend',[b.model.actuator.backend.clamp]),('Servo',[b.update])]:
        motors+='class '+name+':\n'+''.join(inspect.getsource(m) for m in methods)
    files={path:(a.project/path).read_text() for path in ['boogie.py','sim.py','run.py']}
    files['motors.py']=motors
    files['delay.py']='import numpy as np\n'+inspect.getsource(sim.pollen.BamCommandDelay)
    info={'worlds':worlds,'files':files,'joints':sim.JOINTS,'home':sim.HOME,'steps':run.STEPS,
          'mode':int(mujoco.mjtConstraint.mjCNSTR_FRICTION_DOF),'varied':sim.VARIED}
    data=compact(info).encode()
    a.out.mkdir(exist_ok=True,parents=True)
    (a.out/'source.bin').write_bytes(gzip.compress(data,mtime=0))
    pin=compact({'sha':hashlib.sha256(data).hexdigest(),'size':len(data),'pins':PINS})
    (a.out/'pin.js').write_text('export const pin='+pin+';\n')
    print('source.bin',len(data),len(gzip.compress(data,mtime=0)))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('project',type=Path)
    p.add_argument('--out',type=Path,default=Path(__file__).resolve().parents[2]/'docs/lab/microduck-boogie')
    pack(p.parse_args())
