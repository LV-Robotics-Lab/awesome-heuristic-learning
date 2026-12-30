"""Keep MuJoCo 4.2.0 dynamics and separate the display-only triangle arrays."""
import gzip
import hashlib
import json
from pathlib import Path
import struct
import tempfile
import xml.etree.ElementTree as ET
from unittest.mock import patch

import mujoco as mj
import numpy as np


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode(data):
    return json.dumps(data, allow_nan=False, separators=(',', ':')).encode()


def save(file, data):
    with file.open('wb') as f:
        with gzip.GzipFile(filename='', mode='wb', fileobj=f, mtime=0) as z:
            z.write(data)
    return dict(name=file.name, size=len(data), sha=sha(data))


def observe_xml(make):
    """Capture exactly the source-built MJCF passed to the constructor."""
    xml = []
    original = ET.tostring

    def record(node, *args, **kwargs):
        body = original(node, *args, **kwargs)
        if node.tag == 'mujoco':
            xml.append(body)
        return body

    with patch.object(ET, 'tostring', record):
        model = make()
    if not xml:
        raise ValueError('No complete source model captured')
    return model, xml[-1]


def reduce(xml, src, state, randomized):
    root = ET.fromstring(xml)
    world = root.find('worldbody')
    geoms = [g for b in [world, *world.iter('body')] for g in b.findall('geom')]
    assert len(geoms) == src.ngeom
    invisible = np.zeros(src.ngeom, dtype=bool)
    mesh_assets = set()
    for i, g in enumerate(geoms):
        if 'mesh' not in g.attrib:
            continue
        if src.geom_type[i] == mj.mjtGeom.mjGEOM_MESH and (src.geom_contype[i] or src.geom_conaffinity[i]):
            mesh_assets.add(g.get('mesh'))
            continue
        del g.attrib['mesh']
        g.set('pos', ' '.join(map(str, src.geom_pos[i])))
        g.set('quat', ' '.join(map(str, src.geom_quat[i])))
        if src.geom_type[i] == mj.mjtGeom.mjGEOM_CAPSULE:
            g.set('size', ' '.join(map(str, src.geom_size[i,:2])))
        else:
            assert src.geom_type[i] == mj.mjtGeom.mjGEOM_MESH
            assert not (src.geom_contype[i] or src.geom_conaffinity[i])
            invisible[i] = True
            g.set('type', 'sphere')
            g.set('size', '.0001')
            g.set('rgba', '0 0 0 0')
            g.set('mass', '0')
    asset = root.find('asset')
    for e in asset.findall('mesh'):
        if e.get('name') not in mesh_assets:
            asset.remove(e)
        else:
            assert 'file' not in e.attrib
    root.find('compiler').attrib.pop('meshdir', None)
    m = mj.MjModel.from_xml_string(ET.tostring(root,encoding='unicode'))
    assert m.ngeom == src.ngeom and m.nmesh == len(mesh_assets)
    if randomized:
        for key in ('body_pos','body_quat','body_mass','body_inertia','geom_friction','cam_pos'):
            getattr(m,key)[:] = getattr(src,key)
    for key in ('geom_bodyid','geom_contype','geom_conaffinity','body_mass','body_pos','body_quat',
                'body_ipos','body_inertia','body_iquat','geom_friction','geom_solref','geom_solimp',
                'geom_condim','actuator_gainprm','actuator_biasprm','actuator_ctrlrange','qpos0',
                'dof_damping','jnt_axis','dof_armature','cam_pos','cam_quat','cam_fovy'):
        np.testing.assert_array_equal(getattr(m,key),getattr(src,key),err_msg=key)
    for key in ('geom_type','geom_size'):
        np.testing.assert_array_equal(getattr(m,key)[~invisible],getattr(src,key)[~invisible],err_msg=key)
    for key in ('geom_pos','geom_quat','geom_aabb','geom_rbound'):
        a,b=getattr(m,key),getattr(src,key)
        mask=~invisible if key in ('geom_aabb','geom_rbound') else np.ones(src.ngeom,dtype=bool)
        np.testing.assert_allclose(a[mask],b[mask],rtol=0,atol=3e-14,err_msg=key)
        a[mask] = b[mask]
    n = int(src.body_bvhnum.sum())
    np.testing.assert_array_equal(m.body_bvhadr,src.body_bvhadr)
    np.testing.assert_array_equal(m.body_bvhnum,src.body_bvhnum)
    np.testing.assert_array_equal(m.bvh_nodeid[:n],src.bvh_nodeid[:n])
    np.testing.assert_allclose(m.bvh_aabb[:n],src.bvh_aabb[:n],rtol=0,atol=3e-14)
    m.bvh_aabb[:n] = src.bvh_aabb[:n]
    if randomized:
        mj.mj_setConst(m, mj.MjData(m))
    a,b = mj.MjData(src),mj.MjData(m)
    for model,d in ((src,a),(m,b)):
        d.qpos[:] = state.qpos
        d.ctrl[:] = state.ctrl
        d.mocap_pos[:] = state.mocap_pos
        d.mocap_quat[:] = state.mocap_quat
        mj.mj_forward(model,d)
        mj.mj_step(model,d,nstep=100)
    for key in ('qpos','qvel','geom_xpos','geom_xmat','cam_xpos','cam_xmat'):
        np.testing.assert_array_equal(getattr(a,key),getattr(b,key),err_msg=key)
    return m


class Visuals:
    def __init__(self):
        self.meshes = {}

    def mesh(self, m, i):
        k = m.geom_dataid[i]
        a, b = int(m.mesh_vertadr[k]),int(m.mesh_faceadr[k])
        v = np.ascontiguousarray(m.mesh_vert[a:a+m.mesh_vertnum[k]],dtype='<f4')
        f = np.ascontiguousarray(m.mesh_face[b:b+m.mesh_facenum[k]],dtype='<u4')
        assert f.max() < len(v)
        vh,fh=v.tobytes(),f.tobytes()
        key=sha(vh+fh)[:16]
        if key not in self.meshes:
            self.meshes[key]=(len(self.meshes),len(v),len(f),vh,fh)
        return self.meshes[key][0]

    def dump(self, out):
        headers,body=[],bytearray()
        for i,n,k,v,f in self.meshes.values():
            headers.append([i,n,k])
            body.extend(v)
            body.extend(f)
        info=save(out/'meshes.bin',body)
        info['parts']=headers
        return info

    def capture(self, m, d):
        cam=mj.MjvCamera()
        mj.mjv_defaultCamera(cam)
        if m.ncam:
            cam.type=mj.mjtCamera.mjCAMERA_FIXED
            cam.fixedcamid=0
        scene=mj.MjvScene(m,maxgeom=2000)
        mj.mjv_updateScene(m,d,mj.MjvOption(),None,cam,mj.mjtCatBit.mjCAT_ALL,scene)
        shapes=[]
        for g in scene.geoms[:scene.ngeom]:
            assert g.objtype == mj.mjtObj.mjOBJ_GEOM
            i=int(g.objid)
            kind=int(m.geom_type[i])
            assert kind==g.type
            k=self.mesh(m,i) if kind==mj.mjtGeom.mjGEOM_MESH else -1
            shapes.append(dict(i=i,type=kind,name=m.geom(i).name,body=m.body(m.geom_bodyid[i]).name,
                               mesh=k,color=g.rgba.tolist(),size=m.geom_size[i].tolist()))
        assert len(set(o['i'] for o in shapes))==len(shapes)
        return dict(shapes=shapes,fov=m.cam_fovy.tolist(),width=m.vis.quality.numslices,
            rings=m.vis.quality.numstacks,near=m.vis.map.znear*m.stat.extent,
            far=m.vis.map.zfar*m.stat.extent,groups=[m.body(i).name for i in range(m.nbody)],
            joints={m.joint(i).name:[int(m.jnt_qposadr[i]),int(m.jnt_dofadr[i])] for i in range(m.njnt)
                    if m.joint(i).name},names={m.geom(i).name:i for i in range(m.ngeom) if m.geom(i).name})


def write_model(out, file, model, data, meta):
    meta.update(ctrl=data.ctrl.tolist(),qpos=data.qpos.tolist(),mocap=data.mocap_pos.flatten().tolist(),
                mocap_q=data.mocap_quat.flatten().tolist())
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'scene.mjb'
        mj.mj_saveModel(model,str(path),None)
        body=path.read_bytes()
    info=encode(meta)
    return save(out/file,struct.pack('<I',len(info))+info+body)
