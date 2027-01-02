"""Extract visual articulated Panda meshes from RoboBallet. This file has no effect on collisions."""
import gzip,json,struct,sys
from pathlib import Path
import numpy as np
import mujoco as mj
src,dest=[Path(v).resolve() for v in sys.argv[1:3]]
m=mj.MjModel.from_xml_path(str(src/'env/roboballet/data/mujoco_world/assets/franka_emika_panda/panda_nohand.xml'))
groups={}
for g in range(m.ngeom):
    if m.geom_group[g]!=2:continue
    mesh=m.geom_dataid[g]
    body=int(m.geom_bodyid[g])
    mat=m.mat(m.geom_matid[g]).name
    v=m.mesh_vertadr[mesh]
    n=m.mesh_normaladr[mesh]
    f=m.mesh_faceadr[mesh]
    ends=slice(f,f+m.mesh_facenum[mesh])
    rotation=np.zeros(9)
    mj.mju_quat2Mat(rotation,m.geom_quat[g])
    rotation=rotation.reshape(3,3)
    vertices=m.mesh_vert[v+m.mesh_face[ends].ravel()]@rotation.T+m.geom_pos[g]
    normals=m.mesh_normal[n+m.mesh_facenormal[ends].ravel()]@rotation.T
    groups.setdefault((body,mat),[]).append(np.column_stack((vertices,normals)))
meta=[]
data=bytearray()
for (body,mat),entries in groups.items():
    vals,ix=np.unique(np.vstack(entries).astype('<f4'),axis=0,return_inverse=True)
    meta.append([body,mat,len(vals),ix.size])
    data.extend(vals.tobytes())
    data.extend(ix.astype('<u4').tobytes())
index=json.dumps(meta,separators=(',',':')).encode()
index+=b' ' * ((-len(index))%4)
payload=gzip.compress(struct.pack('<I',len(index))+index+data,compresslevel=9,mtime=0)
(dest/'panda.bin').write_bytes(payload)
print(len(meta),sum(g[-1] for g in meta)//3,len(data),len(payload))
