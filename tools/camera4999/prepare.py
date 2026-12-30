"""Compile four pristine MuJoCo workcells. Starts, RGB, actions and scores are not assets."""
import argparse
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import struct
import sys
import tempfile

import mujoco as mj
import numpy as np

from inputs import check, PIN, ARM, PIPER

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'docs/lab/camera4999'
MESH = 'c4a11ccfc71d56ad057efdac3897e5cfcd83b901df0ff045e23d51810738f12a'
ACCEPTED = ('policy.py', 'arena/robot.py', 'arena/tasks.py', 'arena/episode.py', 'arena/scene.py')


def compact(obj):
    return json.dumps(obj, separators=(',', ':'), allow_nan=False).encode()


def gzip_bytes(data):
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out,mode='wb',filename='',mtime=0) as file:
        file.write(data)
    return out.getvalue()


def mesh_index(lab):
    """Find the same PiPER triangles already provided by the RGB module."""
    mesh = json.loads((lab/'jepa2265/files.json').read_bytes())['mesh']
    data = gzip.decompress((lab/'jepa2265/meshes.bin').read_bytes())
    assert len(data)==mesh['size'] and sha256(data).hexdigest()==mesh['sha']==MESH
    pos, lookup = 0, {}
    for i, verts, faces in mesh['parts']:
        end = pos + 12*(verts+faces)
        lookup[sha256(data[pos:end]).digest()] = i
        pos = end
    assert pos==len(data)
    return lookup,mesh


def visuals(m,lookup):
    data = mj.MjData(m)
    mj.mj_forward(m,data)
    view = mj.MjvScene(m,maxgeom=2000)
    cam = mj.MjvCamera()
    mj.mjv_defaultCamera(cam)
    cam.type = mj.mjtCamera.mjCAMERA_FIXED
    cam.fixedcamid = m.camera('top').id
    mj.mjv_updateScene(m,data,mj.MjvOption(),None,cam,mj.mjtCatBit.mjCAT_ALL,view)
    shapes = []
    for g in view.geoms[:view.ngeom]:
        if g.objtype==mj.mjtObj.mjOBJ_SITE:
            continue
        assert g.objtype==mj.mjtObj.mjOBJ_GEOM
        i = int(g.objid)
        kind = int(m.geom_type[i])
        which = -1
        if kind==mj.mjtGeom.mjGEOM_MESH:
            k = m.geom_dataid[i]
            v, f = m.mesh_vertadr[k],m.mesh_faceadr[k]
            verts = m.mesh_vert[v:v+m.mesh_vertnum[k]].astype('<f4').tobytes()
            faces = m.mesh_face[f:f+m.mesh_facenum[k]].astype('<u4').tobytes()
            which = lookup[sha256(verts+faces).digest()]
        shapes.append(dict(i=i,type=kind,name=m.geom(i).name,body=m.body(m.geom_bodyid[i]).name,
                           mesh=which,color=g.rgba.tolist(),size=m.geom_size[i].tolist()))
    assert len(set(o['i'] for o in shapes))==len(shapes)
    assert len([s for s in shapes if s['type']==7])==154
    return shapes


def stripped(spec, original):
    """Retain every geom ID, frame and collision. Keep inert triangles outside solver storage."""
    typ = mj.mjtGeom
    invisible = original.geom_type==typ.mjGEOM_MESH
    assert len(spec.geoms)==original.ngeom
    for i,geom in enumerate(spec.geoms):
        if not geom.meshname:
            continue
        geom.meshname = ''
        if invisible[i]:
            assert not(original.geom_contype[i] or original.geom_conaffinity[i])
            geom.type = typ.mjGEOM_SPHERE
            geom.size = [.0001,0,0]
            geom.mass = 0
        else:
            assert original.geom_type[i]==typ.mjGEOM_CAPSULE
            geom.size = original.geom_size[i]
        geom.pos = original.geom_pos[i]
        geom.quat = original.geom_quat[i]
    for mesh in list(spec.meshes):
        spec.delete(mesh)
    model = spec.compile()
    assert model.nmesh==0
    for key in ('geom_bodyid','geom_contype','geom_conaffinity','body_mass','body_pos','body_quat',
                'body_ipos','body_inertia','body_iquat','geom_friction','geom_solref','geom_solimp',
                'geom_condim','actuator_gainprm','actuator_biasprm','actuator_ctrlrange','qpos0',
                'dof_damping','jnt_axis','dof_armature','cam_pos','cam_quat','cam_fovy','site_pos'):
        np.testing.assert_array_equal(getattr(model,key),getattr(original,key),err_msg=key)
    for key in ('geom_type','geom_size'):
        np.testing.assert_array_equal(getattr(model,key)[~invisible],getattr(original,key)[~invisible],err_msg=key)
    for key in ('geom_pos','geom_quat','geom_aabb','geom_rbound'):
        mask = ~invisible if key in ('geom_aabb','geom_rbound') else np.ones(model.ngeom,dtype=bool)
        a,b = getattr(model,key),getattr(original,key)
        np.testing.assert_allclose(a[mask],b[mask],atol=3e-14,rtol=0,err_msg=key)
        a[mask] = b[mask]
    n = int(original.body_bvhnum.sum())
    for key in ('body_bvhadr','body_bvhnum'):
        np.testing.assert_array_equal(getattr(model,key),getattr(original,key))
    np.testing.assert_array_equal(model.bvh_nodeid[:n],original.bvh_nodeid[:n])
    np.testing.assert_allclose(model.bvh_aabb[:n],original.bvh_aabb[:n],atol=3e-14,rtol=0)
    model.bvh_aabb[:n] = original.bvh_aabb[:n]
    model.stat.extent = original.stat.extent
    return model


def check_starts(scene_name, model):
    """Check that removing draw-only triangles doesn't change settled states."""
    from arena import episode
    stage = episode.Stage(scene_name)
    reduced = episode.Stage.__new__(episode.Stage)
    reduced.__dict__ = stage.__dict__.copy()
    reduced.model, reduced.data = model, mj.MjData(model)
    for seed in (500,701,999):
        def start(stage):
            episode._STAGES[scene_name]=stage
            return episode.Episode(scene_name,'test',seed)
        a,b = start(stage),start(reduced)
        for key in ('qpos','qvel','ctrl','geom_xpos','geom_xmat','cam_xpos','cam_xmat'):
            np.testing.assert_array_equal(getattr(a.data,key),getattr(b.data,key),err_msg=key)
    episode._STAGES.clear()


def pack(root,lab,write):
    check(root)
    sys.path.insert(0,str(root))
    from arena import scene
    lookup,mesh = mesh_index(lab)
    files={}
    def save(name,data,zipped=False):
        path=OUT/name
        if write:
            path.write_bytes(gzip_bytes(data) if zipped else data)
        current=path.read_bytes()
        assert (gzip.decompress(current) if zipped else current)==data,name
        files[name]=[len(data),sha256(data).hexdigest()]

    for name in ACCEPTED:
        save(Path(name).name+'.txt',(root/name).read_bytes())
    save('LICENSE.txt',(root/'LICENSE').read_bytes())
    save('PiPER-LICENSE.txt',(root/PIPER/'LICENSE').read_bytes())
    save('bridge.py',(OUT/'bridge.py').read_bytes())
    for key in scene.TASK_BUILDERS:
        spec=scene.build_spec(key)
        original=spec.compile()
        shapes=visuals(original,lookup)
        m=stripped(spec,original)
        meta=compact(dict(scene=key,shapes=shapes))
        with tempfile.TemporaryDirectory() as tmp:
            dest=Path(tmp)/'workcell.mjb'
            mj.mj_saveModel(m,str(dest),None)
            body=dest.read_bytes()
        check_starts(key,m)
        save(key+'.bin',struct.pack('<I',len(meta))+meta+body,True)
        print(key, len(shapes),'visible geoms',len(body),'solver bytes')
    table=dict(commit=PIN,arm=ARM,mesh=mesh,files=files)
    save('manifest.js',b'// Generated by tools/camera4999/prepare.py\nexport default '+compact(table)+b';\n')


if __name__=='__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('root',type=Path)
    args.add_argument('--lab',type=Path,default=OUT.parent)
    args.add_argument('--write',action='store_true')
    opts=args.parse_args()
    pack(opts.root.resolve(),opts.lab.resolve(),opts.write)
