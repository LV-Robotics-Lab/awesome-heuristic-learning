"""Attach licensed drawing-only meshes to the untouched code_cross models.

python surfaces.py CBWBT_CHECKOUT GMR_CHECKOUT [--write]
GMR revision 25f56db79ac411258b377b6d4ccba0c8ff3372ac, fast-simplification 0.2.0.
"""
import argparse
import gzip
import json
import os
from pathlib import Path
import subprocess as sp
import sys
from tempfile import TemporaryDirectory

import fast_simplification as fs

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from pack import ROBOTS, OUT, validate, digest, mj, np

VISUAL = dict(unitree_g1='g1_mocap_29dof.xml', unitree_h1='h1.xml',
              booster_t1_29dof='t1_mocap.xml', engineai_pm01='pm_v2.xml')


def align(m, v, robot, ref):
    # Some MJCFs bake a fixed rotation into a link's local frame. Compute
    # that rigid transform from a common pose rather than copying local xyz.
    a,b = mj.MjData(m),mj.MjData(v)
    assert m.nq == v.nq
    assert [m.joint(i).name for i in range(1,m.njnt)] == [v.joint(i).name for i in range(1,v.njnt)]
    bodies={m.body(i).name:i for i in range(1,m.nbody)}
    mapping=[]
    for i in range(1,v.nbody):
        parent=i
        while v.body(parent).name not in bodies:
            assert parent>0 and not v.body_jntnum[parent]
            parent=v.body_parentid[parent]
        mapping.append(bodies[v.body(parent).name])
    joints=np.array(mapping)
    assert set(joints)==set(bodies.values())
    def frames(q):
        a.qpos[:]=b.qpos[:]=q
        mj.mj_kinematics(m,a)
        mj.mj_kinematics(v,b)
        src=a.xmat[joints].reshape(-1,3,3)
        R=src.transpose(0,2,1)
        return R @ b.xmat[1:].reshape(-1,3,3), (R @ (b.xpos[1:]-a.xpos[joints])[:,:,None])[:,:,0]
    rot,offset=frames(np.r_[0.,0.,1.,1.,0.,0.,0.,np.zeros(m.nu)])
    err=np.zeros(2)
    for q in ref.qpos:
        P,t=frames(q)
        err=np.maximum(err,[np.abs(P-rot).max(),np.linalg.norm(t-offset,axis=1).max()])
    print(robot,'visual alignment max rotation element, offset (m)',*err,flush=True)
    assert err[0] < .001 and err[1] < .001, robot
    return mapping,rot,offset


def pack(root, gmr, name, target):
    sys.path.insert(0,str(root))
    os.environ['CBWBT_ROBOT']=name
    from cbwbt import plant, motion
    m=plant.build()
    ref=motion.load(root/'examples'/(name+'.npz'))
    info=dict(bodies=m.nbody,shadows=[m.body(plant.TRACKED[k]).id for k in (0,3,6)])
    if name=='x2_ultra':
        # Reuse the already published drawing after checking its transforms.
        from xml.etree import ElementTree as ET
        def layout(doc):
            return [(b.get('name'),[(g.get('mesh'),g.get('pos'),g.get('quat')) for g in b if g.get('mesh')])
                    for b in ET.parse(doc).findall('.//body')]
        assert layout(plant.ASSETS/'model.xml')==layout(root.parent/'code/assets/x2.xml')
        base=json.loads((OUT.parent/'assets.js').read_text().split(' = ',1)[1].strip().rstrip(';'))
        raw=gzip.decompress((OUT.parent/'shell.bin').read_bytes())
        assert digest(raw)['sha']==base['shell']['sha']
        info.update(file='../shell.bin',**base['shell'])
    else:
        v=(mj.MjModel.from_xml_path(str(gmr/'assets'/name/VISUAL[name]))
           if name in VISUAL else plant.build(visual=True))
        ids,R,t=align(m,v,name,ref)
        keep=np.flatnonzero((v.geom_type==mj.mjtGeom.mjGEOM_MESH)&(v.geom_contype==0)&(v.geom_conaffinity==0))
        weights=np.sqrt(v.mesh_facenum[v.geom_dataid[keep]])
        shapes=[]
        blob=bytearray()
        for i,share in zip(keep,weights/weights.sum()):
            b=v.geom_bodyid[i]-1
            idx=v.geom_dataid[i]
            start,face=v.mesh_vertadr[idx],v.mesh_faceadr[idx]
            vertices=v.mesh_vert[start:start+v.mesh_vertnum[idx]].astype(float)
            faces=v.mesh_face[face:face+v.mesh_facenum[idx]].copy()
            local=np.empty(9)
            mj.mju_quat2Mat(local,v.geom_quat[i])
            vertices=(vertices@local.reshape(3,3).T+v.geom_pos[i])@R[b].T+t[b]
            count=max(250,round(share*83000))
            if count<len(faces):
                vertices,faces=fs.simplify(vertices,faces,target_count=count,agg=6)
            assert 0<=faces.min() and faces.max()<len(vertices)<65536 and np.isfinite(vertices).all()
            blob.extend(vertices.astype('<f4').tobytes())
            blob.extend(faces.astype('<u2').tobytes())
            blob.extend(bytes(-len(blob)%4))
            mat=v.geom_matid[i]
            color=v.mat_rgba[mat] if mat>=0 else v.geom_rgba[i]
            shapes.append([ids[b],len(vertices),len(faces),*color.astype(float).round(4).tolist()])
        assert set(ids).issubset({r[0] for r in shapes})
        info.update(file=name+'-visual.bin',shapes=shapes,**digest(blob))
        (target/info['file']).write_bytes(gzip.compress(bytes(blob),mtime=0))
    print(name,len(info['shapes']),sum(v[2] for v in info['shapes']),'triangles',flush=True)
    (target/(name+'.json')).write_text(json.dumps(info))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('gmr',type=Path)
    p.add_argument('--robot',choices=ROBOTS)
    p.add_argument('--tmp',type=Path)
    p.add_argument('--write',action='store_true')
    a=p.parse_args()
    root=a.source.resolve()/'code_cross'
    if a.robot:
        pack(root,a.gmr.resolve(),a.robot,a.tmp)
        return
    validate(root)
    shells={}
    with TemporaryDirectory() as tmp:
        for robot in ROBOTS:
            sp.run([sys.executable,'-IB',__file__,a.source,a.gmr,'--robot',robot,'--tmp',tmp],check=True)
            item=shells[robot]=json.loads((Path(tmp)/(robot+'.json')).read_text())
            if robot!='x2_ultra':
                local=OUT/item['file']
                data=(Path(tmp)/item['file']).read_bytes()
                if a.write:
                    local.write_bytes(data)
                else:
                    assert gzip.decompress(data)==gzip.decompress(local.read_bytes())
            license=(root/'robots'/robot/'LICENSE').read_bytes()
            dest=OUT/('LICENSE-'+robot+'.txt')
            if a.write:
                dest.write_bytes(license)
            else:
                assert dest.read_bytes()==license
    js='export const shells = '+json.dumps(shells,separators=(',',':'))+';\n'
    if a.write:
        (OUT/'shells.js').write_text(js)
    else:
        assert (OUT/'shells.js').read_text()==js


if __name__=='__main__':
    main()
