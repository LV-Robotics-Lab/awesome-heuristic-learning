"""Package the upstream MJCF scenes, policies and display meshes.

Usage: python pack.py /.../heuristic-humanoid-tennis
The upstream checkout needs its assets/unitree_g1 directory as described in README.md.
"""
from pathlib import Path
import argparse
import gc
import gzip
import hashlib
import json
import re
import shutil
import struct
import sys
import tempfile
import xml.etree.ElementTree as ET

import fast_simplification as fs
import mujoco as mj
import numpy as np

HERE=Path(__file__).resolve().parent
LAB=HERE.parents[1]/"docs/lab/g1-tennis"
SRC=LAB/"source"
AUTHOR="eb0b15fa1c0ed0fd7bb21a96f6fd289a5b1b544f"
ASSET="a931da5a70320ba3f07d38debcf71458a005530d"
XML="g1_mjx_w_racket_wo_ball.xml"
POLICIES={"compact":"champion_compact_35kb.py","precision":"champion_precision_35kb.py","readable":"champion_readable_125kb.py"}
def jpack(o):
    return json.dumps(o,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
def sha(b):
    return hashlib.sha256(b).hexdigest()
def store(key,b,compress=False):
    location=LAB/key
    location.parent.mkdir(parents=True,exist_ok=True)
    out=gzip.compress(b,compresslevel=9,mtime=0) if compress else b
    location.write_bytes(out)
    return [len(out),len(b),sha(b)]
def native(root):
    if mj.__version__!="3.6.0":raise RuntimeError("This MJB targets MuJoCo 3.6.0.")
    sys.path.insert(0,str(root))
    from env.tennis_env import OfficialLatentTennisEnv
    from env.selfplay_arena import DualG1SelfPlayArena
    return (OfficialLatentTennisEnv,DualG1SelfPlayArena)
def decimate(m,i):
    lo=m.mesh_vertadr[i];n=m.mesh_vertnum[i];face=m.mesh_faceadr[i];count=m.mesh_facenum[i]
    pts=m.mesh_vert[lo:lo+n].copy()
    faces=m.mesh_face[face:face+count].copy()
    name=m.mesh(i).name
    # All dimensions here are display-only. Store vertices in the mesh's
    # original compiled local frame, before the rigid placement on each link.
    want=5200 if 'tennis' in name else 2300 if ('head' in name or 'torso' in name) else 1350
    if count>want:
        pts,faces=fs.simplify(pts,faces,target_count=want)
    assert len(pts)<65536
    # Center of mass is outside the surface on a racket. Per-axis
    # normalization avoids loss of resolution on slender links.
    center=(pts.max(0)+pts.min(0))*.5
    scale=np.maximum((pts.max(0)-pts.min(0))/65534,1e-12)
    return (dict(n=len(pts),f=len(faces),c=center.tolist(),s=scale.tolist()),
        np.round((pts-center)/scale).astype('<i2').tobytes()+faces.astype('<u2').tobytes())
def index(m):
    d={}
    for attr,field in (("body","nbody"),("actuator","nu"),("geom","ngeom"),("joint","njnt"),("pair","npair"),("site","nsite")):
        d[attr]=[getattr(m,attr)(i).name for i in range(getattr(m,field))]
    return d
def graphics(m,records,buf):
    geoms=[]
    # The source duplicates several visual geoms. Render one copy.
    seen=set()
    for j in range(m.ngeom):
        g=m.geom(j);mid=m.geom_matid[j];bid=int(m.geom_bodyid[j]);typ=int(m.geom_type[j])
        name=g.name
        mesh=None
        if typ==7:
            meshid=int(m.geom_dataid[j])
            mesh=re.sub('^p[12]_','',m.mesh(meshid).name)
            assert not (m.geom_contype[j] or m.geom_conaffinity[j])
            assert j not in m.pair_geom1 and j not in m.pair_geom2
            if mesh not in records:
                spec,data=decimate(m,meshid)
                records[mesh]={**spec,'start':len(buf)}
                buf.extend(data)
        elif bid and ('ball_geom' not in name and 'jersey' not in name and 'ring' not in name):
            continue
        elif not bid and typ==0: continue
        rgba=m.geom_rgba[j] if mid<0 else m.mat_rgba[mid]
        record=dict(name=name,b=bid,p=m.geom_pos[j].tolist(),q=m.geom_quat[j].tolist(),rgb=rgba.tolist(),
                    mesh=mesh,type=typ,s=m.geom_size[j].tolist())
        key=(mesh,bid,tuple(record['p']),tuple(record['q']),name)
        if key not in seen: geoms.append(record);seen.add(key)
    return geoms
def minimal(assets,tmp):
    # Keep the same visual geom slots in the physics scene. Only their
    # non-colliding, zero-density triangle data is omitted.
    doc=ET.parse(assets/XML)
    for mesh in doc.findall('./asset/mesh'):
        if 'file' not in mesh.attrib: continue
        del mesh.attrib['file']
        mesh.set('vertex','0 0 0 .02 0 0 0 .02 0 0 0 .02')
    doc.write(tmp/XML)
def compare_fields(a,b):
    """All dynamics operands, control inputs, joint addresses and collision geometries."""
    fields=('body_mass body_inertia body_ipos body_iquat body_pos body_quat body_parentid body_mocapid '
        'jnt_type jnt_bodyid jnt_range jnt_pos jnt_axis jnt_dofadr jnt_qposadr jnt_solimp jnt_solref '
        'jnt_stiffness qpos0 dof_damping dof_frictionloss dof_armature dof_invweight0 '
        'geom_type geom_contype geom_conaffinity geom_bodyid pair_geom1 pair_geom2 pair_friction '
        'pair_solimp pair_solref pair_dim pair_margin actuator_trnid actuator_gear actuator_gainprm '
        'actuator_ctrlrange actuator_forcerange site_pos site_quat').split()
    for k in fields:
        assert np.array_equal(getattr(a,k),getattr(b,k)),k
    for k in ('geom_pos','geom_quat','geom_size','geom_solimp','geom_solref','geom_friction','geom_rbound'):
        keep=a.geom_type!=7
        assert np.array_equal(getattr(a,k)[keep],getattr(b,k)[keep]),k
    assert index(a)==index(b)
    return len(fields)+7
def run(root):
    assets=root/'assets/unitree_g1'
    if mj.__version__ != '3.6.0':
        raise ValueError('The browser loads MuJoCo 3.6.0 binaries')
    files={}
    fixed=[XML]+[e.get('file') for e in ET.parse(assets/XML).findall('./asset/mesh') if e.get('file')]
    expected=json.loads((HERE/'assets.json').read_text())
    if {n:sha((assets/n).read_bytes()) for n in fixed} != expected:
        raise ValueError('Check the Unitree assets against LATENT '+ASSET)
    pins=LAB/'pins.js'
    pinfile=json.loads(pins.read_text().split('export const pins = ')[1].split(';')[0]) if pins.exists() else None
    paths=[root/'env/tennis_env.py',root/'env/selfplay_arena.py',*[root/'policies'/v for v in POLICIES.values()]]
    source={'source/'+p.name+'.txt':p.read_bytes() for p in paths}
    if pinfile and (pinfile['repo']!=AUTHOR or any(sha(v)!=pinfile['files'][k][2] for k,v in source.items())):
        raise ValueError('Check the upstream source against '+AUTHOR)
    for k,v in source.items():
        files[k]=store(k,v)
    for src,dest in ((root/'LICENSE','LICENSE-Chenxu-Bai.txt'),(assets/'LICENSE','LICENSE-Unitree.txt')):
        store('source/'+dest,src.read_bytes())
    records={};buf=bytearray()
    for cls,kind in zip(native(root),('single','dual')):
        with tempfile.TemporaryDirectory() as t:
            tmp=Path(t);minimal(assets,tmp)
            full=cls(asset_dir=assets); small=cls(asset_dir=tmp)
            m=full.model
            fields=compare_fields(m,small.model)
            names=index(m)
            metadata=dict(name=names,shapes={},indices={},params={},extra={},geoms=graphics(m,records,buf))
            for k in ('body_mocapid','jnt_type','jnt_bodyid','jnt_dofadr','jnt_qposadr'):
                metadata['indices'][k]=getattr(m,k).tolist()
            for k in ('nbody','nq','nv','njnt','npair','nu','nmocap'):
                metadata['params'][k]=getattr(m,k)
            for k in ('_p1_body_geom_names','_p2_body_geom_names','_p1_foot_pair_names','_p2_foot_pair_names','_robot_body_geom_names'):
                if hasattr(full,k):metadata['extra'][k]=getattr(full,k)
            for obj,keys in ((m,'body_mass body_ipos dof_armature dof_frictionloss pair_friction pair_solref'),
                             (full.data,'qpos qvel ctrl xfrc_applied mocap_pos xpos xquat xmat')):
                for k in keys.split(): metadata['shapes'][k]=getattr(obj,k).shape
            mj.mj_saveModel(small.model, str(tmp/'m.mjb'))
            b=(tmp/'m.mjb').read_bytes()
            files[kind+'.bin']=store(kind+'.bin',b,True)
            files[kind+'.json']=store(kind+'.json',jpack(metadata)+b'\n')
            print(kind,'fields',fields,'size',len(b),'bodies',m.nbody,'mesh display count',len(records))
            del m,full,small,obj
            gc.collect()
    hist=jpack(records);pack=struct.pack('<I',len(hist))+hist+buf
    files['geometry.bin']=store('geometry.bin',pack,True)
    details=dict(repo=AUTHOR,asset=ASSET,policies=POLICIES,files=files)
    (LAB/'pins.js').write_text('// Generated by tools/g1-tennis/pack.py\nexport const pins = '+json.dumps(details,indent=2)+';\n')
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('repo',type=Path)
    run(p.parse_args().repo.resolve())
