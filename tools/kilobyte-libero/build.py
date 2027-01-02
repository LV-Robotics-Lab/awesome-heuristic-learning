"""Prepare LIBERO 10 task 05 and its original first-frame observations."""
from pathlib import Path
import gzip,json,sys
import numpy as np
from xml.etree import ElementTree as ET

here=Path(__file__).resolve().parent
lab=here.parents[1]/'docs/lab'
sys.path.insert(0,str(here.parent/'libero67'))
from native import shared,shared_draw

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
    # LIBERO installs its fixed caddy after parsing the XML. Mirror that
    # assignment before saving the binary. Shift uses XY only at reset.
    c=m.body('desk_caddy_1_main').id
    for key in ('body_pos','body_quat'):
        getattr(model,key)[c]=getattr(m,key)[c]
    for key in ('body_pos', 'body_quat', 'body_mass', 'body_inertia', 'body_iquat',
                'body_ipos', 'body_jntadr', 'jnt_pos', 'jnt_axis', 'jnt_dofadr',
                'dof_invweight0', 'dof_armature', 'dof_damping', 'actuator_ctrlrange',
                'actuator_gainprm', 'qpos0', 'site_pos', 'site_quat'):
        a,b=getattr(m,key),getattr(model,key)
        assert np.array_equal(a,b),key
    return model, text



upstream=Path(sys.argv[1]).resolve()
work=Path(sys.argv[2]).resolve()
work.mkdir(exist_ok=True,parents=True)
sys.path.insert(0,str(upstream/'bookfix'))
from physical import Measured
from trial import states,mj,GOALS,language,Sensors
import robosuite

def dump(value):
    def enc(x):
        if hasattr(x,'tolist'):return x.tolist()
        raise TypeError(x)
    return json.dumps(value,default=enc,allow_nan=False,separators=(',',':')).encode()

def save(name,b):
    (work/name).write_bytes(gzip.compress(b,mtime=0))

def shapes(m):
    # MuJoCo recompiles mesh axes. Fit every original visual triangle to
    # the site's shared arm, checking all vertices in each link's frame.
    xyz=shared_draw(*reversed(shared(lab,'arm')))
    out=[]
    error=0
    for j in range(m.ngeom):
        b=m.body(m.geom_bodyid[j]).name
        if b.startswith(('robot0','gripper0')):
            if m.geom_group[j]!=1:continue
            idx=m.geom_dataid[j]
            if idx<0:continue
            name=m.mesh(idx).name
            key=name.replace('gripper0_hand_vis','gripper0_right_hand_vis').replace('gripper0_finger_vis','gripper0_right_finger_vis')
            src=xyz[key]
            s,i=m.mesh_vertadr[idx],m.mesh_faceadr[idx]
            vert=m.mesh_vert[s+m.mesh_face[i:i+m.mesh_facenum[idx]].ravel()]
            mat=np.empty(9)
            mj.mju_quat2Mat(mat,m.geom_quat[j])
            dest=vert@mat.reshape(3,3).T+m.geom_pos[j]
            assert src.shape==dest.shape
            a,c=src.mean(0),dest.mean(0)
            u,_,v=np.linalg.svd((src-a).T@(dest-c))
            r=(u@v).T
            pos=c-r@a
            err=np.linalg.norm(src@r.T+pos-dest,axis=1).max()
            assert err < .00001 and np.linalg.det(r)>.99,(name,err)
            error=max(error,err)
            quat=np.empty(4)
            mj.mju_mat2Quat(quat,np.ascontiguousarray(r).ravel())
            mat=m.geom_matid[j]
            color=m.mat_rgba[mat,:3] if mat>=0 else m.geom_rgba[j,:3]
            geom=dict(mesh=key,quat=quat,pos=pos,rgb=color)
        else:
            if m.geom_group[j]!=0 or b=='world':continue
            geom=dict(quat=m.geom_quat[j],pos=m.geom_pos[j],kind=m.geom_type[j],size=m.geom_size[j])
        out.append(dict(body=m.geom_bodyid[j],**geom))
    print('Maximum visual link error (m)',error)
    return out

def scene():
    assert mj.__version__=='2.3.7' and robosuite.__version__=='1.4.0'
    task=5
    env=Measured(task)
    try:
        robot=env.env.robots[0]
        env.env.seed(0)
        env.env.env.reset()
        home=env.d.qpos[:9].copy()
        model,_=reduced(env.env,lab,mj)
        visual=shapes(env.m)
        buf=np.empty(mj.mj_sizeModel(model),np.uint8)
        mj.mj_saveModel(model,None,buf)
        assert b'/Users/' not in buf.tobytes()
        save('physics.bin',buf.tobytes())
        e=env.env.env
        region=GOALS[task]
        caddy=model.body('desk_caddy_1_main').id
        book=model.body('black_book_1_main').id
        spec=dict(language=language(5), nq=model.nq, nv=model.nv, nb=model.nbody, ns=model.nsite,
                  home=home, site=robot.eef_site_id, name=robot.controller.eef_name,
                  grip=model.body(robot.robot_model.eef_name).id,ref=model.site(region).id,
                  half=e.object_sites_dict[region].size, range=model.actuator_ctrlrange,
                  bodies=[model.body(i).name for i in range(model.nbody)],book=book,caddy=caddy,
                  poses=states(5)[10:,1:].copy(),shapes=visual,configs=[])
        phase=[(481307,164273),(883491,529481)]
        samples=[np.load(upstream/f'bookfix/sample/{s}5-15.npz') for s in ('','v3/')]
        assert np.array_equal(samples[0]['image'],samples[1]['image'])
        save('paired.bin',samples[0]['image'].tobytes())
        for a,(layout,noise) in enumerate(phase):
            images=[]
            for k in range(10,50):
                x=layout+500+k
                frame=env.place(k,x)
                assert frame.shape==(256,256,3)
                images.append(frame)
                if a==0 and k==15:
                    assert np.array_equal(samples[0]['params'],env.coords)
                    print('Apple vs published noisy frame, differing bytes',np.count_nonzero(Sensors(noise+500+k).frame(frame)!=samples[0]['image']))
                spec['configs'].append(dict(layout=k,seed=noise+500+k,draw=env.draw,offset=env.coords[0],
                     mount=env.m.body_pos[caddy,:2].copy(),position=env.goal))
            # Losslessly difference each capture against the first camera view.
            clean=np.stack(images)
            clean[1:]-=clean[0]
            save(('fresh' if a else 'matched')+'.bin',clean.tobytes())
            print('Captured',len(images),'starting RGB images',flush=True)
        floor=model.geom(env.m.geom(env.floor).name).id
        assert model.geom_bodyid[floor]==caddy
        spec['floor']=floor
        save('scene.bin',dump(spec))
        print('Wrote',work,home,spec['half'],floor)
    finally:env.close()

if __name__=='__main__':scene()
