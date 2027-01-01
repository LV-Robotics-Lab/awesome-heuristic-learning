"""Build reproducible, pinned Microduck repair assets without redistributing hardware meshes."""
from native import ALL,JOBS,PINS,pinned,HERE,sha256,Path,json,np,mujoco,spec,verifier
from duck_lab import envs, runner
from dataclasses import asdict
from argparse import ArgumentParser
import ast, os, inspect, re, gzip, copy, xml.etree.ElementTree as ET

def compact(x):
    return json.dumps(x,separators=(',',':'),ensure_ascii=False,allow_nan=False,
                      default=lambda y:y.tolist() if hasattr(y,'tolist') else str(y))

def numbers(v):
    return ' '.join(repr(float(x)) for x in v)

def source_xml(w,m):
    path=envs.SCENE_ALLCOLLISIONS_BACKLASH_XML if w.backlash else envs.SCENE_ALLCOLLISIONS_XML
    s=mujoco.MjSpec.from_file(str(path))
    envs.name_servo_collision_geoms(s)
    envs.apply_full_collision_props(s,w)
    envs.attach_payload(s,w)
    envs.configure_spec_for_bam(s,force_limit=m.actuator_forcerange[0,1])
    s.compile()
    x=ET.fromstring(s.to_xml())
    # to_xml writes six significant digits. Keep the source inertia tensors,
    # full-precision joint limits, geometry and BAM armature / force limits.
    robot=ET.parse(path.parent/ET.parse(path).find('include').get('file')).getroot()
    for b in x.findall('.//body'):
        name=b.get('name')
        i=b.find('inertial')
        if name=='backpack_payload':
            if i is None:
                i=ET.SubElement(b,'inertial',pos=numbers(m.body(name).ipos),mass=str(float(w.payload_mass_kg)))
            i.set('diaginertia',numbers(m.body(name).inertia));continue
        if i is None:continue
        n=robot.find(f".//body[@name='{name}']/inertial")
        if n is not None:i.clear();i.attrib.update(n.attrib)
    for j in x.findall('.//joint[@name]'):
        if j.get('type')=='free':continue
        k=m.joint(j.get('name')).id
        if m.jnt_limited[k]:j.set('range',numbers(m.jnt_range[k]))
        j.set('armature',str(float(m.dof_armature[m.jnt_dofadr[k]])))
    for i,a in enumerate(x.find('actuator')):
        a.set('forcerange',numbers(m.actuator_forcerange[i]))
    for i,k in enumerate(x.find('keyframe')):
        k.set('qpos',numbers(m.key_qpos[i]));k.set('ctrl',numbers(m.key_ctrl[i]))
    if w.floor_pitch_deg:x.find(".//geom[@name='floor']").set('quat',numbers(m.geom('floor').quat))
    option=x.find('option')
    if option is None:option=ET.SubElement(x,'option')
    option.set('timestep',str(m.opt.timestep));option.set('iterations',str(m.opt.iterations))
    xml=ET.tostring(x,encoding='unicode')
    cwd=os.getcwd()
    try:
        os.chdir(path.parent)
        q=mujoco.MjModel.from_xml_string(xml)
    finally:
        os.chdir(cwd)
    mujoco.mj_setConst(q,mujoco.MjData(q))
    altered={}
    for name in dir(m):
        if name.startswith('_') or name=='mesh_pathadr':continue
        a=getattr(m,name)
        if not isinstance(a,np.ndarray):continue
        b=getattr(q,name)
        if not np.array_equal(a,b):
            altered[name]=float(np.max(abs(a-b))) if a.shape==b.shape else [a.shape,b.shape]
    print(w.name,altered,flush=True)
    assert not altered,altered
    assert '/Users/' not in xml
    return xml


def model_meta(m,d,b,w):
    names={}
    for kind,n in [('key',m.nkey),('body',m.nbody),('geom',m.ngeom),('joint',m.njnt),('sensor',m.nsensor),('site',m.nsite)]:
        names[kind]=[getattr(m,kind)(i).name for i in range(n)]
    fields='sensor_adr sensor_dim jnt_bodyid jnt_qposadr jnt_range body_parentid geom_bodyid geom_contype geom_conaffinity dof_damping dof_frictionloss'
    parts='qpos qvel qacc site_xpos site_xmat xpos xquat xmat sensordata qfrc_bias qfrc_constraint qfrc_actuator'
    return {
        'names':names,'model':{k:getattr(m,k) for k in fields.split()},
        'shape':[(k,getattr(d,k).size,getattr(d,k).shape) for k in parts.split()],
        'bam':{k:v for k,v in vars(b).items() if k not in ('model','mujoco_model','mujoco_data','dofs','dof_to_q_target')},
        'arrays':[k for k,v in vars(b).items() if isinstance(v,np.ndarray)],
        'gear':{k:v for k,v in vars(b.model).items() if isinstance(v,(float,int,str,bool))},
        'params':{k:v.value for k,v in b.model.get_parameters().items()},
        'motor':{k:v for k,v in vars(b.model.actuator).items() if k in ('vin','kp','error_gain','max_pwm','max_current')},
        'hash':verifier.model_sha256(m,w),'pitch':w.floor_pitch_deg,
    }

def modules(folder,b):
    base=folder/'src/src/duck_lab'
    get=lambda k:(base/(k+'.py')).read_text()
    ctrl=get('bam_ctrl').replace('from bam.model import Model, load_model','').replace('from bam.mujoco import MujocoController','MujocoController = object')
    # Only the set-down function is required, preserve source line numbers.
    init=['']*(runner._set_initial_state.__code__.co_firstlineno-1)
    init[0]='from __future__ import annotations\nimport mujoco, numpy as np, math\nfrom duck_lab.constants import JOINT_NAMES'
    init[1:3]=[]
    init.append(inspect.getsource(runner._set_initial_state))
    v=get('v2/verifier').split('def verify(')[0].splitlines()
    # No file/process transport, native isolation or policy sandbox in WebAssembly.
    # Use the original runner and rules. Pause after the initial and each recorded state.
    for i,line in enumerate(v):
        if i+1 in (35,36,37) and ('sandbox' in line or 'isolation' in line or 'policy_gate' in line):v[i]=''
        if line.startswith(('from duck_lab.v2.isolation','from duck_lab.v2.policy_gate','from duck_lab.v2.sandbox')) or 75<=i+1<=252:
            v[i]=''
        if line.strip()=='aborted = record_state()':v[i]=line+'; yield locals()'
    v[284:296]=['']*12
    code='from __future__ import annotations\nimport numpy as np\n'
    for name,methods in [('Gear',[b.model.compute_frictions]),
                         ('Motor',[b.model.actuator.compute_control,b.model.actuator.compute_torque]),
                         ('Backend',[b.model.actuator.backend.clamp])]:
        code+=f'class {name}:\n'+''.join(inspect.getsource(m) for m in methods)
    return {
        'duck_lab/__init__.py':'','duck_lab/constants.py':get('constants'),
        'duck_lab/bam_ctrl.py':ctrl,'duck_lab/runner.py':'\n'.join(init),
        'duck_lab/sensors.py':get('sensors'),'duck_lab/envs.py':get('envs'),
        'duck_lab/v2/__init__.py':'','duck_lab/v2/spec.py':get('v2/spec').split('def public_env_label')[0],
        'duck_lab/v2/verifier.py':'\n'.join(v),'motors.py':code,
        'duck_lab/v2/worker.py':get('v2/worker').split('def _describe')[0],
    }

def pack(folder,out):
    robot=envs.SCENE_ALLCOLLISIONS_XML.parent
    meshes={}
    worlds={}
    programs={}
    for env in ALL:
        w=spec.resolve_env(env)
        m,d,b,_=envs.build_mujoco_world(w)
        xml=source_xml(w,m)
        for mesh in ET.fromstring(xml).findall('asset/mesh'):
            name=mesh.get('file')
            data=(robot/'assets'/name).read_bytes()
            meshes[name]=[len(data),sha256(data).hexdigest()]
        worlds[env]=dict(xml=xml,**model_meta(m,d,b,w))
        if env==ALL[0]:files=modules(folder,b)
        envs._COMPILED_CACHE.clear()
        del d,m,b
        for job in JOBS:
            for side in ('frozen','repair'):
                key=f'{env}/{job}/{side}'
                source,o=pinned(folder,key)
                programs[key]=dict(source=source, sha=PINS[key]['sha'],path=PINS[key]['source'],
                                   selected=o.get('locked_try',0),passes=o['exam_passes'],
                                   passed={str(row['seed']):row['passed'] for row in o['exam']})
    tests={job:[asdict(t) for t in spec.exam_tests(job)] for job in JOBS}
    for k,v in files.items():compile(v,k,'exec')
    core={'worlds':worlds,'files':files,'programs':programs,'tests':tests,
          'bridge':(out/'bridge.py').read_text()}
    raw=compact(core).encode()
    assert b'/Users/' not in raw
    (out/'source.bin').write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
    pin=dict(size=len(raw),sha=sha256(raw).hexdigest(),meshes=meshes)
    (out/'pin.js').write_text('export const pin='+compact(pin)+';\n')
    print(len(meshes),sum(m[0] for m in meshes.values()),len(raw),pin['sha'])

if __name__=='__main__':
    p=ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('output',type=Path)
    a=p.parse_args()
    pack(a.source.resolve(),a.output.resolve())
