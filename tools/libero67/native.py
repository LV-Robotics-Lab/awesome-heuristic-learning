"""Build the small physics fixture and run the upstream object #1 benchmark."""
from __future__ import annotations

import argparse
import contextlib
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import random
import struct
import sys
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET
import zipfile

import numpy as np

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[1] / 'docs' / 'lab'
PUBLIC = DOCS / 'libero67'
LIBERO = '8f1084e3132a39270c3a13ebe37270a43ece2a01'
POLICY = 'ec253023ef1bfce97c0805a57d85d2a00c925bb6'


def normal(x):
    if isinstance(x, np.ndarray):
        return x.tolist()
    if isinstance(x, np.generic):
        return x.item()
    raise TypeError(type(x))


def dump(x):
    return json.dumps(x, default=normal, allow_nan=False, separators=(',', ':'))


def sha(x):
    return hashlib.sha256(x).hexdigest()


def shared(base, name):
    buf = gzip.decompress((base/'rs-golf'/(name+'.bin')).read_bytes())
    n, = struct.unpack_from('<I', buf)
    return json.loads(buf[4:4+n]), buf[4+((n+3)&~3):]


def reduced(env, base, mj):
    # Keep every collision geom, joint and inertia. Strip display-only triangle
    # meshes and textures, retaining small primitive group 1 geoms (incl. floor).
    root = ET.fromstring(env.env.model.get_xml())
    root.find('compiler').attrib.pop('meshdir')
    assert root.find('compiler').get('inertiagrouprange') == '0 0'
    size = root.find('size')
    size.attrib.clear()
    size.set('memory', '16M')
    for node in root.iter():
        for g in list(node.findall('geom')):
            if g.get('mesh') and g.get('group') == '1':
                assert g.get('contype') == g.get('conaffinity') == '0'
                node.remove(g)
    used = {g.get('mesh') for g in root.findall('.//geom')}
    asset = root.find('asset')
    data = {}
    offsets, buf = shared(base, 'meshes')
    meshes = {buf[i:i+n]: key for key, (i, n) in offsets.items()}
    for node in list(asset):
        if node.tag == 'texture' or (node.tag == 'mesh' and node.get('name') not in used):
            asset.remove(node)
        elif node.tag == 'material':
            node.attrib.pop('texture', None)
        elif node.tag == 'mesh':
            raw = Path(node.get('file')).read_bytes()
            file = meshes[raw]
            data[file] = raw
            node.set('file', file)
    text = ET.tostring(root, encoding='unicode')
    assert '/Users/' not in text and '/home/' not in text
    model = mj.MjModel.from_xml_string(text, assets=data)
    m = env.sim.model._model
    for key in ('body_pos', 'body_quat', 'body_mass', 'body_inertia', 'body_iquat',
                'body_ipos', 'body_jntadr', 'jnt_pos', 'jnt_axis', 'jnt_dofadr',
                'dof_invweight0', 'dof_armature', 'dof_damping', 'actuator_ctrlrange',
                'actuator_gainprm', 'qpos0', 'site_pos', 'site_quat'):
        assert np.array_equal(getattr(m, key), getattr(model, key)), key
    return model, text


def manifest(prefix, path):
    path = path.resolve()
    data = path.read_bytes()
    return dict(path=str(path.relative_to(prefix)), bytes=len(data), digest=sha(data))


def raw_init(fname):
    # This archive contains one protocol-2 BINUNICODE ndarray. Read just the
    # numeric bytes. No pickle deserialization is needed in the browser.
    raw = zipfile.ZipFile(fname).read('archive/data.pkl')
    assert raw[188:189] == b'X'
    size, = struct.unpack_from('<I', raw, 189)
    return np.frombuffer(raw[193:193+size].decode().encode('latin1'), '<f8').reshape(50, 110)


def shared_draw(data, meta):
    xyz = {}
    buf=np.frombuffer(data,'<u2')
    j=0
    for key,entry in meta.items():
        n,f=entry['n']*3,entry['f']*3
        coords=buf[j:j+n].reshape(3,-1).cumsum(1,dtype='<u2').T
        faces=buf[j+n:j+n+f].cumsum(dtype='<u2')
        j+=n+f
        xyz[key]=(coords*entry['step']+entry['lo'])[faces]
    return xyz


def reuse(m, j, xyz):
    # Both models use the same triangles. MuJoCo changes the local principal
    # axes during compilation. Recover that rigid transform, test every vertex.
    import mujoco
    idx=m.geom_dataid[j]
    s=m.mesh_vertadr[idx]
    i=m.mesh_faceadr[idx]
    vert=m.mesh_vert[s+m.mesh_face[i:i+m.mesh_facenum[idx]].ravel()]
    mat=np.empty(9)
    mujoco.mju_quat2Mat(mat,m.geom_quat[j])
    v=vert @ mat.reshape(3,3).T + m.geom_pos[j]
    assert xyz.shape==v.shape, (m.geom(j).name,xyz.shape,v.shape)
    a,b=xyz.mean(0),v.mean(0)
    U,_,V=np.linalg.svd((xyz-a).T @ (v-b))
    r=(U@V).T
    t=b-r@a
    error=np.linalg.norm(xyz@r.T+t-v,axis=1).max()
    assert error < .00001 and np.linalg.det(r) > .99, (m.geom(j).name,error)
    q=np.empty(4)
    mujoco.mju_mat2Quat(q, np.ascontiguousarray(r).ravel())
    # mjr_uploadMesh in MuJoCo 3.3.1 picks a normal separately per
    # triangle corner. Retain seams after sharing the compact arm positions.
    ids=m.mesh_facenormal[i:i+m.mesh_facenum[idx]].ravel()
    normal=m.mesh_normal[m.mesh_normaladr[idx]+ids]
    if m.mesh_texcoordadr[idx]<0:
        a,b,c=vert.reshape(-1,3,3).transpose(1,0,2)
        face=np.cross(b-a,c-a)
        length=np.linalg.norm(face,axis=1)
        face[length<1e-10]=[0,0,1]
        face[length>=1e-10]/=length[length>=1e-10,None]
        face=face.repeat(3,axis=0)
        flat=(face*normal).sum(axis=1)<.8
        normal[flat]=face[flat]
    normal=(normal @ mat.reshape(3,3).T) @ r
    packed=np.rint(127.0*normal).clip(-127,127).astype('i1')
    return t,q,error,packed.tobytes()


def scene(env, lib, base):
    m = env.sim.model._model
    asset = ET.fromstring(env.env.model.get_xml()).find('asset')
    nodes = {n.get('name'): n for n in list(asset)}
    meta,data = shared(base, 'arm')
    arm = shared_draw(data,meta)
    files = {}
    shapes = []
    max_err = 0.
    normals={}
    for j in range(m.ngeom):
        if m.geom_group[j] != 1:
            continue
        mat = m.geom_matid[j]
        geo = dict(id=j, name=m.geom(j).name, body=m.geom_bodyid[j],
                   xyz=m.geom_pos[j], quat=m.geom_quat[j], size=m.geom_size[j],
                   type=int(m.geom_type[j]), rgba=m.geom_rgba[j], spec=.5, gloss=.5)
        if mat >= 0:
            node = nodes[m.mat(mat).name]
            if np.array_equal(m.geom_rgba[j], np.asarray([.5,.5,.5,1],np.float32)):
                geo['rgba'] = m.mat_rgba[mat]
            geo.update(spec=m.mat_specular[mat], gloss=m.mat_shininess[mat])
            if node.get('texture'):
                key = geo['texture'] = node.get('texture')
                files[key] = manifest(lib, Path(nodes[key].get('file')))
                geo.update(repeat=m.mat_texrepeat[mat], uniform=bool(m.mat_texuniform[mat]))
        i = m.geom_dataid[j]
        if i >= 0:
            name = m.mesh(i).name
            key = name.replace('gripper0_hand_vis','gripper0_right_hand_vis').replace(
                'gripper0_finger_vis','gripper0_right_finger_vis')
            if key in arm:
                pos,quat,err,nrm=reuse(m,j,arm[key])
                if key in normals:
                    assert normals[key]==nrm
                normals[key]=nrm
                max_err=max(err,max_err)
                geo.update(arm=key,xyz=pos,quat=quat)
            else:
                n = nodes[name]
                files[key] = manifest(lib, Path(n.get('file')))
                geo.update(mesh=key, scale=np.fromstring(n.get('scale'),sep=' '))
                # The original MSH coordinates already include the translation
                # and rotation that mj_compile folds into geom_pos/geom_quat.
                g = next(g for g in ET.fromstring(env.env.model.get_xml()).findall('.//geom')
                         if g.get('mesh') == name)
                geo.update(xyz=np.fromstring(g.get('pos','0 0 0'),sep=' '),
                           quat=np.fromstring(g.get('quat','1 0 0 0'),sep=' '))
        shapes.append(geo)
    cam = [dict(body=m.cam_bodyid[i], xyz=m.cam_pos[i], quat=m.cam_quat[i], fov=m.cam_fovy[i])
           for i in (m.cam('agentview').id,m.cam('robot0_eye_in_hand').id)]
    light = [{k:getattr(m,'light_'+k)[j] for k in ('pos','dir','ambient','diffuse',
              'specular','attenuation','cutoff','exponent')} for j in range(m.nlight)]
    head = {k:getattr(m.vis.headlight,k) for k in ('active','ambient','diffuse','specular')}
    print('Shared Panda vertex error (m)', max_err)
    normal_bytes=b''.join(normals[k] for k in meta if k in normals)
    (PUBLIC/'normal.bin').write_bytes(gzip.compress(normal_bytes,mtime=0))
    return dict(shapes=shapes, cameras=cam, lights=light, head=head,
                normal=dict(sha=sha(normal_bytes),size=len(normal_bytes)),
                near=m.vis.map.znear*m.stat.extent, far=m.vis.map.zfar*m.stat.extent), files


def bundle(env, starts, lang, src, lib, base, simulation, seed, mj):
    from importlib.metadata import version
    import robosuite
    assert version('robosuite')=='1.4.1' and mj.__version__=='3.3.1'
    rs = Path(robosuite.__file__).parent
    pin = {}
    def copy(file, path):
        p = PUBLIC / 'src' / path
        p.parent.mkdir(exist_ok=True, parents=True)
        content = file.read_bytes()
        p.write_bytes(content)
        pin[path] = sha(content)
    for name in ['policy/agent.py', 'policy/priors.json', 'demo.py', 'NOTICE.md', 'LICENSE']+[
            'benchmark/'+x+'.py' for x in ['simulation','controller','assess','cases','protocol','shove']]:
        copy(src/name, name+('.txt' if name.endswith('.py') else ''))
    for name in ['controllers/base_controller.py', 'controllers/osc.py', 'utils/transform_utils.py',
                 'utils/control_utils.py', 'controllers/config/osc_pose.json']:
        copy(rs/name, 'robosuite/'+name+('.txt' if name.endswith('.py') else ''))
    copy(next(rs.parent.glob('robosuite-1.4.1.dist-info/LICENSE')), 'robosuite/LICENSE')
    copy(lib/'libero/libero/envs/objects/site_object.py', 'libero/site_object.py.txt')
    copy(lib/'LICENSE', 'libero/LICENSE')
    state = lib/'libero/libero/init_files/libero_object'/(lang.replace(' ','_')+'.pruned_init')
    assert np.array_equal(raw_init(state), np.asarray(starts))
    model, text = reduced(env,base,mj)
    visual, files = scene(env,lib,base)
    files['states'] = manifest(lib,state)
    policy = {k:manifest(src,src/f) for k,f in [('bank','policy/perception.xz'),
                                               ('demo','example/observations.xz')]}
    for x in files.values():
        x['upstream'] = 'libero'
    for x in policy.values():
        x['upstream'] = 'policy'
    rng = seed(1,1,48)
    random.seed(rng)
    np.random.seed(rng)
    env.seed(rng)
    simulation.sensors(env,3)
    env.reset()
    r = env.robots[0]
    sim = env.sim
    region = 'basket_1_contain_region'
    need = env.obj_of_interest
    spec = dict(xml=text, language=lang, nq=model.nq, nv=model.nv, nb=model.nbody, ng=model.ngeom,
                ns=model.nsite, home=sim.data._data.qpos[:9], site=r.eef_site_id, name=r.controller.eef_name,
                eef=model.body(r.robot_model.eef_name).id,
                fingers=r.gripper.important_geoms, region=model.site(region).id,
                half=env.env.object_sites_dict[region].size, keys=need,
                names={k:env.env.objects_dict[k].root_body for k in need},
                **{k:getattr(model,k) for k in ('body_ipos','body_mass','body_jntadr','jnt_dofadr',
                                                 'geom_bodyid','actuator_ctrlrange')},
                bodies={model.body(j).name:j for j in range(model.nbody)},
                geoms={model.geom(j).name:j for j in range(model.ngeom)})
    data = dump({'spec':spec,'visual':visual}).encode()
    (PUBLIC/'scene.bin').write_bytes(gzip.compress(data, mtime=0))
    info = dict(src=pin, remote={**policy,**files}, revision={'policy':POLICY,'libero':LIBERO},
                scene=dict(sha=sha(data),size=len(data)))
    (PUBLIC/'files.js').write_text('// Generated by native.py --pack\nexport const files='+dump(info)+';\n')
    print('Reduced model',model.ngeom,model.nmesh,'files',len(files),sum(x['bytes'] for x in files.values()))


@contextlib.contextmanager
def upstream(src, lib):
    sys.path.insert(0,str(src))
    import run
    with TemporaryDirectory() as work:
        run.setup(lib, lib/'libero/libero', work)
        if sys.platform=='darwin':
            os.environ['MUJOCO_GL']='cgl'
            os.environ.pop('PYOPENGL_PLATFORM',None)
        from benchmark import simulation as s, controller
        from benchmark.cases import push_seed, seed
        import mujoco as mj
        env, starts, lang = s.problem(s.suites(False)[1], 1, 1)
        try:
            yield env,starts,lang,s,controller,push_seed,seed,mj
        finally:
            env.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('src',type=Path)
    parser.add_argument('lib',type=Path)
    parser.add_argument('--pack',action='store_true')
    parser.add_argument('--assets',type=Path, default=DOCS)
    args=parser.parse_args()
    src,lib = args.src.resolve(), args.lib.resolve()
    with upstream(src,lib) as (env,starts,lang,s,controller,push_seed,seed,mj):
        if args.pack:
            bundle(env,starts,lang,src,lib,args.assets,s,seed,mj)
