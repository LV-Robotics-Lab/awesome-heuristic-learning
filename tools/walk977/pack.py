"""Pack static Menagerie models for the web. The model contains no trajectories."""
from pathlib import Path
from xml.etree import ElementTree as ET
import argparse
import gzip
import hashlib
import json
import struct
import numpy as np
import mujoco as mj

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'docs/lab/walk977'
SOURCES = json.loads((HERE/'sources.json').read_bytes())


def digest(b):
    return hashlib.sha256(b).hexdigest()


def verify(root, row):
    for name, want in row['files'].items():
        if digest((root/name).read_bytes()) != want:
            raise ValueError(f'Menagerie input mismatch {name}')


def payload(header, body):
    raw = json.dumps(header,separators=(',',':'),allow_nan=False).encode()
    return struct.pack('<I', len(raw)) + raw + body


def physical(root, ref):
    """Keep collision assets verbatim. Replace display-only meshes in the solver.

    The renderer has the actual surfaces. Stand-ins keep geom numbering stable.
    Models here use explicit inertials. Check the physical arrays after compilation.
    """
    scene = ET.parse(root/'scene.xml').getroot()
    child = scene.find('include')
    xml = ET.parse(root/child.get('file')).getroot()
    scene.remove(child)
    scene[:0] = list(xml)
    ids = {int(ref.geom_dataid[i]) for i in range(ref.ngeom)
           if ref.geom_type[i] == mj.mjtGeom.mjGEOM_MESH and
           (ref.geom_contype[i] or ref.geom_conaffinity[i])}
    files = {}
    for mesh in scene.findall('./asset/mesh'):
        file = mesh.attrib['file']
        name = mesh.get('name', Path(file).stem)
        i = ref.mesh(name).id
        if i in ids:
            files['assets/'+file] = (root/'assets'/file).read_bytes()
            continue
        mesh.attrib.clear()
        mesh.set('name',name)
        mesh.set('vertex','0 0 0  .001 0 0  0 .001 0  0 0 .001')
    for texture in scene.findall('./asset/texture'):
        name = texture.get('name')
        kind = texture.get('type','cube')
        texture.attrib.clear()
        if name:
            texture.set('name',name)
        texture.attrib.update(type=kind, builtin='flat',width='8',height='8' if kind=='2d' else '48')
    stat = scene.find('statistic')
    if stat is None:
        stat = ET.SubElement(scene,'statistic')
    for attr in ['extent','meansize','meanmass']:
        stat.set(attr,repr(float(getattr(ref.stat,attr))))
    stat.set('center',' '.join(repr(float(x)) for x in ref.stat.center))
    text = ET.tostring(scene,encoding='unicode')
    model = mj.MjModel.from_xml_string(text,assets=files)
    active = (ref.geom_contype | ref.geom_conaffinity) != 0
    for key in ['geom_bodyid','geom_group','geom_contype','geom_conaffinity','geom_type',
                'geom_solref','geom_solimp','geom_condim','geom_friction','geom_priority','geom_dataid',
                'body_mass','body_inertia','body_pos','body_quat','body_ipos','body_iquat','body_parentid',
                'body_bvhadr','body_bvhnum','dof_damping','dof_frictionloss','dof_armature','qpos0',
                'actuator_gainprm','actuator_biasprm','actuator_ctrlrange','actuator_forcerange',
                'actuator_biastype','actuator_gaintype','actuator_forcelimited','actuator_trnid',
                'jnt_pos','jnt_axis','jnt_range','jnt_qposadr','jnt_dofadr','jnt_type','key_qpos','key_qvel']:
        np.testing.assert_array_equal(getattr(ref,key),getattr(model,key),err_msg=key)
    for key in ['geom_pos','geom_quat','geom_aabb','geom_rbound','geom_size']:
        np.testing.assert_array_equal(getattr(ref,key)[active],getattr(model,key)[active],err_msg=key)
    for i in ids:
        for key,start,n in [('mesh_vert','mesh_vertadr','mesh_vertnum'),('mesh_face','mesh_faceadr','mesh_facenum')]:
            def mesh_part(m):
                s = int(getattr(m,start)[i])
                return getattr(m,key)[s:s+getattr(m,n)[i]]
            np.testing.assert_array_equal(mesh_part(model),mesh_part(ref))
    for opt in ('integrator','timestep','impratio','cone','solver','iterations','tolerance'):
        assert getattr(model.opt,opt) == getattr(ref.opt,opt)
    a,b = mj.MjData(ref),mj.MjData(model)
    for _ in range(16):
        mj.mj_step(ref,a)
        mj.mj_step(model,b)
        np.testing.assert_array_equal(a.qpos,b.qpos)
        np.testing.assert_array_equal(a.qvel,b.qvel)
    return payload(dict(xml=text,files=[[k,len(v)] for k,v in files.items()]), b''.join(files.values()))


def pack_indices(ids):
    """Zigzag LEB128 on the difference between neighboring vertex indices."""
    diff = np.diff(ids.astype(np.int32),prepend=np.int32(0))
    u = ((diff << 1) ^ (diff >> 31)).astype(np.uint32)
    if u.max() >= 1<<28:
        raise ValueError('Unexpected mesh index')
    shift = np.arange(4,dtype=np.uint32) * 7
    lanes = u[:,None] >> shift
    use = lanes>0
    use[:,0] = True
    return ((lanes & 127) | ((lanes>=128)<<7))[use].astype('u1').tobytes()


def shape(m, mid, tex):
    """Keep triangle order. RGB is sampled from the model at each texture corner."""
    start = m.mesh_faceadr[mid]
    sl = slice(start,start+m.mesh_facenum[mid])
    xyz = m.mesh_vert[m.mesh_vertadr[mid]+m.mesh_face[sl].reshape(-1)]
    normals = m.mesh_normal[m.mesh_normaladr[mid]+m.mesh_facenormal[sl].reshape(-1)]
    assert np.abs(xyz).max() < .6553
    values = [np.rint(xyz * 50000).astype('<i2').view('u1'),np.rint(normals * 127).astype('i1').view('u1')]
    if tex >= 0:
        coords = m.mesh_facetexcoord[sl].reshape(-1)
        if m.mesh_texcoordadr[mid]>=0 and coords.min()>=0:
            uv = m.mesh_texcoord[m.mesh_texcoordadr[mid]+coords]
            w,h,c = int(m.tex_width[tex]),int(m.tex_height[tex]),int(m.tex_nchannel[tex])
            base = int(m.tex_adr[tex])
            pixels = m.tex_data[base:base+w*h*c].reshape(h,w,c)
            x = np.rint(uv[:,0]*(w-1)).astype(int).clip(0,w-1)
            y = np.rint(uv[:,1]*(h-1)).astype(int).clip(0,h-1)
            values.append(pixels[y,x,:3])
    rows = np.ascontiguousarray(np.column_stack(values))
    stride = rows.shape[1]
    assert stride in (9,12)
    packed = rows.view('V'+str(stride)).ravel()
    _,first,reverse = np.unique(packed,return_index=True,return_inverse=True)
    order = np.argsort(first)
    index = np.empty(order.shape,dtype=np.int32)
    index[order] = np.arange(len(order))
    ids = index[reverse.ravel()]
    unique = rows[first[order]]
    assert np.array_equal(unique[ids],rows)
    raw = unique.tobytes()+pack_indices(ids)
    return len(unique),len(ids),stride,raw


def visual(m):
    mesh_map, blocks, surfaces = {}, [], []
    buf = bytearray()
    for gid in np.flatnonzero(m.geom_group==2):
        assert m.geom_type[gid]==mj.mjtGeom.mjGEOM_MESH
        assert m.geom_contype[gid]==0 and m.geom_conaffinity[gid]==0
        mid,mat = int(m.geom_dataid[gid]),int(m.geom_matid[gid])
        tex = int(m.mat_texid[mat,mj.mjtTextureRole.mjTEXROLE_RGB]) if mat>=0 else -1
        color = m.mat_rgba[mat] if mat>=0 else m.geom_rgba[gid]
        key = mid,tex
        if key not in mesh_map:
            mesh_map[key] = len(blocks)
            n,t,stride,b = shape(m,mid,tex)
            blocks.append([len(buf),n,t,stride])
            buf.extend(b)
        surfaces.append(dict(body=int(m.geom_bodyid[gid]),mesh=mesh_map[key],
            rgb=color[:3].tolist(),pos=m.geom_pos[gid].tolist(),quat=m.geom_quat[gid].tolist()))
    return payload(dict(blocks=blocks,surfaces=surfaces),bytes(buf))


def output(path,data,write,compress=True):
    if write:
        path.parent.mkdir(exist_ok=True,parents=True)
        path.write_bytes(gzip.compress(data,compresslevel=6,mtime=0) if compress else data)
    stored = path.read_bytes()
    if (gzip.decompress(stored) if compress else stored) != data:
        raise ValueError(f'Output mismatch {path}')
    return len(data),digest(data)


def pack(root, write, robots):
    if mj.__version__ != '4.2.0':
        raise ValueError('Install MuJoCo 4.2.0')
    info={}
    for key, row in SOURCES['robots'].items():
        if robots and key not in robots:
            continue
        verify(root,row)
        folder=root/row['folder']
        original=mj.MjModel.from_xml_path(str(folder/'scene.xml'))
        chunks={}
        for name,func in [('model',lambda:physical(folder,original)),('visual',lambda:visual(original))]:
            file=OUT/'models'/f'{key}-{name}.bin'
            chunks[name]=output(file,func(),write)
            print(key,name,chunks[name][0],file.stat().st_size,flush=True)
        output(OUT/'models'/f'{key}-LICENSE.txt',(folder/'LICENSE').read_bytes(),write,False)
        info[key]=dict(folder=row['folder'],nv=original.nv,nbody=original.nbody,**chunks)
        del original
    if not robots:
        output(OUT/'models.json',(json.dumps(info,indent=2)+'\n').encode(),write,False)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('menagerie',type=Path)
    parser.add_argument('robots',nargs='*')
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    pack(args.menagerie.resolve(),args.write,args.robots)
