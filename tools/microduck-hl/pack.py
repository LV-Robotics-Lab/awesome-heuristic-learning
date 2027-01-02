"""Build on a 64-bit little-endian host from DesertsP/microduck_hl at REV."""
from pathlib import Path
import os, json, sys, subprocess, gzip, shutil, hashlib, tempfile
import xml.etree.ElementTree as ET
import numpy as np
import mujoco as mj
import fast_simplification as fs

REV = "6e85f2313d3be7b1d92a9786ed7000d03fadfe3c"
SRC = Path.cwd()
sys.path.insert(0,str(SRC))
from sim import native
from sim.__main__ import Runtime, archived_case, references, inputs, evaluate

TOOL=Path(__file__).resolve().parent
LAB=TOOL.parents[1]/'docs/lab/microduck-hl'
LAB.mkdir(exist_ok=True,parents=True)
ROBOT=SRC/'sim/robot'
POL=SRC/'policies/night01_main'
def jsonstr(x):
    return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(',',':'))
def write(name,data):
    (LAB/name).write_bytes(gzip.compress(data,compresslevel=7,mtime=0))
    return [len(data),hashlib.sha256(data).hexdigest()]
def prepare():
    for f in ['LICENSE','NOTICE','sim/robot/TRAINING-LICENSE','sim/robot/UPSTREAM-LICENSE',
              'sim/robot/UPSTREAM-NOTICE.md','third_party/BAM-LICENSE.txt']:
        shutil.copyfile(f,LAB/Path(f).name)
    # macOS Zig 0.14 can fail on newer SDKs. Use system clang with the same options.
    if sys.platform=='darwin':
        def build(src):
            path=Path(folder)/(src.stem+'.so')
            subprocess.run(['clang','-shared','-fPIC','-fdeclspec','-Wno-ignored-attributes',
                            '-O2','-ffp-contract=off','-I',str(Path(mj.__file__).parent/'include'),str(src),'-o',str(path)],check=True)
            return path
        native.build=build
    return Runtime()
def model(sim):
    m=sim.m
    xml=ET.parse(ROBOT/'robot_walk_backlash.xml').getroot()
    keep=set()
    for geom in xml.iter('geom'):
        if not geom.get('mesh'):continue
        if geom.get('class')=='visual':
            # No collision or inertia contribution. Keep the geom ID in place.
            del geom.attrib['mesh']
            geom.set('type','sphere');geom.set('size','.001')
        else:keep.add(geom.get('mesh'))
    files={}
    for asset in xml.iter('asset'):
        for mesh in list(asset.findall('mesh')):
            name=mesh.get('file')
            if mesh.get('name',Path(name).stem) in keep:files['assets/'+name]=(ROBOT/'assets'/name).read_bytes()
            else:asset.remove(mesh)
    scene=(ROBOT/'scene_walk_backlash.xml').read_text().replace('<include file="robot_walk_backlash.xml" />',''.join(ET.tostring(e,encoding='unicode') for e in xml))
    short=mj.MjModel.from_xml_string(scene,assets=files)
    assert m.ngeom==short.ngeom
    assert np.array_equal(m.geom_bodyid,short.geom_bodyid)
    assert np.array_equal(m.geom_contype,short.geom_contype)
    for i in range(m.ngeom):
        if m.geom_type[i]!=short.geom_type[i]:
            assert m.geom_contype[i]==0 and m.geom_conaffinity[i]==0
    meshes={};pieces=[];render=[]
    for i in range(m.ngeom):
        if m.geom_type[i]!=mj.mjtGeom.mjGEOM_MESH or m.geom_group[i]!=2:continue
        idx=int(m.geom_dataid[i]);name=m.mesh(idx).name
        if name not in meshes:
            a,b=m.mesh_vertadr[idx],m.mesh_faceadr[idx]
            v=m.mesh_vert[a:a+m.mesh_vertnum[idx]].astype(float)
            f=m.mesh_face[b:b+m.mesh_facenum[idx]].copy()
            n=max(250,round(.21*len(f)))
            if len(f)>n:v,f=fs.simplify(v,f,target_count=n)
            meshes[name]=[len(v),len(f)]
            render.extend([v.astype('<f4').tobytes(),f.astype('<i4').tobytes()])
        rgba=m.mat_rgba[m.geom_matid[i]] if m.geom_matid[i]>=0 else m.geom_rgba[i]
        pieces.append([int(m.geom_bodyid[i]),name,m.geom_pos[i].tolist(),m.geom_quat[i].tolist(),rgba[:3].tolist()])
    return dict(scene=scene,stl={k:len(v) for k,v in files.items()},meshes=meshes,pieces=pieces,
                visual=write('geometry.bin',b''.join(render)),collision=write('solids.bin',b''.join(files.values())))
def pack():
    rt=prepare();s=rt.sim
    base=model(s)
    ids='r004096 r004852 r000000 r001024 r002048 r005120'.split()
    archive=references(ids,['code'])
    cases={};report={}
    files={path:Path(path).read_text() for path in ['policies/night01_main/controller.c','experiment01/engine.c','experiment01/score.py','experiment01/revision.py','sim/frozen_env.py','policies/night01_main/manifest.json','LICENSE']}
    for id in ids:
        case=archived_case(id)
        cfg=s.reset(case['seed'],case['family'],'export')
        cfg.stopx=10 if case['task']=='long' else 0
        x,stops=inputs(case['seed'],case['task'],case['vx'],noise=True)
        fields='body_mass body_inertia body_ipos body_iquat body_pos jnt_axis jnt_range geom_pos geom_solref geom_friction geom_condim geom_priority dof_armature dof_damping dof_solimp dof_solref dof_frictionloss actuator_gainprm actuator_biasprm actuator_forcelimited actuator_ctrllimited'
        params={k:getattr(s.m,k).ravel().tolist() for k in fields.split()}
        native_row=evaluate(rt,case)['code']
        ref=archive[id,'code']
        print(id,native_row['success'],native_row['ticks'],native_row['final_x'],str(ref)[:130],flush=True)
        report[id]=dict(native=native_row,archive={k:ref[k] for k in ('trajectory','ticks','success','final_x','final_y','hard','errors') if k in ref})
        cases[id]=dict(id=id,task=case['task'],family=case['family'],seed=str(case['seed']),vx=case['vx'],
            config=np.frombuffer(bytes(cfg),dtype='<f8').tolist(),params=params,
            drive=write(id+'.bin',x.astype('<f8').tobytes()),ms=int(5*cfg.lag),mass=round(float(1000*s.m.body_mass.sum())),ticks=ref["ticks"],passed=ref["success"],errors=ref["hard"]+ref["errors"])
    (TOOL/'native.json').write_text(json.dumps(dict(commit=REV,host=sys.platform,mujoco=mj.__version__,numpy=np.__version__,results=report),indent=2)+'\n')
    data=write('world.bin',jsonstr(dict(**base,cases=cases,files=files)).encode())
    (LAB/'pin.js').write_text("export const rev='"+REV+"';\nexport const world="+jsonstr(data)+";\n")
with tempfile.TemporaryDirectory() as folder:
    pack()
