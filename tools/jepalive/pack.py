"""Separate render meshes from four compiled PiPER scenes, retaining dynamics."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import tempfile
from xml.etree import ElementTree as ET

import mujoco as mj
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SCENES = {
    'tracking': 'c425fecc16b6126d0d2ff5f85eeed062f027b8cfc47e7410567b8070fb7946ba',
    'jepa': 'a1cc537930e0976adea3a1f1de5ef600790403a33725016edf6b13fca550ac81',
    'cube': '356456371d2964b9da6bf9bdb262d82b706b3819b5b6cb5c5991aac33c87e207',
    'marker': '94572736ef4435530a26c1cbfcc57c64fad62ffebb866b3aca09120a4df214fd'
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def save(file, data):
    with file.open('wb') as f:
        with gzip.GzipFile(filename='', mode='wb', fileobj=f, mtime=0) as z:
            z.write(data)
    return dict(bytes=len(data), sha256=digest(data))


def reduced(file, source):
    # Body inertias are explicit in the original robot. All mechanical
    # contacts use fitted capsules or boxes. Retain the exact local frames
    # of visual geometries so that their transforms still come from MuJoCo.
    tree = ET.parse(file)
    asset = tree.find('asset')
    for node in asset.findall('mesh'):
        asset.remove(node)
    world = tree.find('worldbody')
    geoms = [g for body in [world, *world.iter('body')] for g in body.findall('geom')]
    assert len(geoms) == source.ngeom
    for i, g in enumerate(geoms):
        if 'mesh' not in g.attrib:
            continue
        del g.attrib['mesh']
        g.set('pos', ' '.join(map(str, source.geom_pos[i])))
        g.set('quat', ' '.join(map(str, source.geom_quat[i])))
        if source.geom_type[i] == mj.mjtGeom.mjGEOM_CAPSULE:
            g.set('size', ' '.join(map(str, source.geom_size[i, :2])))
        else:
            assert source.geom_type[i] == mj.mjtGeom.mjGEOM_MESH
            assert source.geom_contype[i] == source.geom_conaffinity[i] == 0
            g.set('type', 'sphere')
            g.set('size', '0.0001')
            g.set('rgba', '0 0 0 0')
    model = mj.MjModel.from_xml_string(ET.tostring(tree.getroot(), encoding='unicode'))
    assert model.ngeom == source.ngeom and not model.nmesh
    solid = source.geom_group != 2
    for key in ('geom_bodyid', 'geom_contype', 'geom_conaffinity', 'body_mass', 'body_ipos',
                'body_inertia', 'body_iquat', 'geom_friction', 'geom_solref', 'geom_solimp',
                'geom_condim', 'actuator_gainprm', 'actuator_biasprm', 'actuator_ctrlrange',
                'qpos0', 'key_qpos', 'key_ctrl', 'dof_damping', 'jnt_axis', 'dof_armature'):
        np.testing.assert_array_equal(getattr(model, key), getattr(source, key), err_msg=key)
    for key in ('geom_type','geom_size'):
        np.testing.assert_array_equal(getattr(model,key)[solid],getattr(source,key)[solid],err_msg=key)
    for key in ('geom_pos','geom_quat','geom_aabb','geom_rbound','bvh_aabb'):
        a,b = getattr(model,key), getattr(source,key)
        if key.startswith('geom_') and key not in ('geom_pos','geom_quat'):
            np.testing.assert_allclose(a[solid], b[solid], rtol=0, atol=2e-14, err_msg=key)
            a[solid] = b[solid]
        elif key=='bvh_aabb':
            assert model.nbvh == source.body_bvhnum.sum()
            np.testing.assert_array_equal(model.body_bvhadr,source.body_bvhadr)
            np.testing.assert_array_equal(model.body_bvhnum,source.body_bvhnum)
            np.testing.assert_allclose(a,b[:model.nbvh],rtol=0,atol=2e-14,err_msg=key)
            a[:] = b[:model.nbvh]
        else:
            np.testing.assert_allclose(a,b,rtol=0,atol=2e-14,err_msg=key)
            a[:] = b
    np.testing.assert_array_equal(source.bvh_nodeid[:model.nbvh],model.bvh_nodeid)
    # Check the first contact and integration steps before writing this model.
    d1,d2 = mj.MjData(source),mj.MjData(model)
    for m,d in ((source,d1),(model,d2)):
        mj.mj_resetDataKeyframe(m,d,0)
        mj.mj_forward(m,d)
        mj.mj_step(m,d,nstep=100)
        mj.mj_forward(m,d)
    for key in ('qpos','qvel','geom_xpos','geom_xmat','cam_xpos','cam_xmat'):
        np.testing.assert_array_equal(getattr(d1,key),getattr(d2,key),err_msg=key)
    return model


def visuals(m, mesh_files):
    shapes = []
    for i in range(m.ngeom):
        if m.geom_group[i] >= 3:
            continue
        mat = int(m.geom_matid[i])
        color = m.mat_rgba[mat] if mat >= 0 else m.geom_rgba[i]
        if not color[3]:
            continue
        k = int(m.geom_dataid[i])
        if m.geom_type[i]==mj.mjtGeom.mjGEOM_MESH and k not in mesh_files:
            a,b = int(m.mesh_vertadr[k]),int(m.mesh_faceadr[k])
            v = np.ascontiguousarray(m.mesh_vert[a:a+m.mesh_vertnum[k]],dtype='<f4')
            f = np.ascontiguousarray(m.mesh_face[b:b+m.mesh_facenum[k]],dtype='<u4')
            assert f.max()<len(v)
            mesh_files[k] = (v,f)
        shapes.append(dict(i=i, type=int(m.geom_type[i]), mesh=k,
                           body=m.body(m.geom_bodyid[i]).name, name=m.geom(i).name,
                           size=m.geom_size[i].tolist(), color=color.tolist()))
    return shapes


def build(root, out, tasks):
    assert mj.__version__=='3.4.0'
    out.mkdir(parents=True,exist_ok=True)
    assert digest((root/'piper.zip').read_bytes())=='37559b38ddb82655378103c526c38864e80dd75e6ccb6c3da126e8287a732f2b'
    (out/'LICENSE-PiPER.txt').write_bytes((root/'third_party/PiPER-LICENSE').read_bytes())
    mesh_files = {}
    manifest = {}
    for task in tasks:
        file = root / (task+'.xml')
        assert digest(file.read_bytes()) == SCENES[task]
        m = mj.MjModel.from_xml_path(str(file))
        model = reduced(file,m)
        head = m.camera('head').id
        meta = dict(nq=m.nq,nv=m.nv,nu=m.nu,ncam=m.ncam,ngeom=m.ngeom,
            body=[m.body(i).name for i in range(m.nbody)],
            sites=[m.site(i).name for i in range(m.nsite)],
            joints={m.joint(i).name:[int(m.jnt_qposadr[i]),int(m.jnt_dofadr[i])] for i in range(m.njnt)},
            head=head,fovy=float(m.cam_fovy[head]),zNear=m.stat.extent*m.vis.map.znear,
            zFar=m.stat.extent*m.vis.map.zfar,slices=m.vis.quality.numslices,
            shapes=visuals(m,mesh_files))
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / (task+'.mjb')
            mj.mj_saveModel(model,str(path),None)
            meta['solver'] = save(out/(task+'.bin'),path.read_bytes())
        data = json.dumps(meta,separators=(',',':')).encode()
        manifest[task] = save(out/(task+'-view.bin'),data)
        print(task,meta['solver'],len(meta['shapes']),'visible geometries',flush=True)
    headers,content=[],bytearray()
    for key,(v,f) in sorted(mesh_files.items()):
        headers.append([key,len(v),len(f)])
        content.extend(v.tobytes())
        content.extend(f.tobytes())
    info=save(out/'arms.bin',content)
    info['meshes']=headers
    manifest['arms']=info
    print(len(headers),sum(f for _,_,f in headers),'triangles',len(content),'bytes')
    (out/'scenes.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('sim',type=Path)
    parser.add_argument('--out',type=Path,default=ROOT/'docs/lab/jepalive')
    parser.add_argument('tasks',nargs='*')
    args=parser.parse_args()
    build(args.sim,args.out,args.tasks or list(SCENES))
