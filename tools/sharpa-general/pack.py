"""Store only new bytes relative to the shared Sharpa Wave 01 scene."""
from pathlib import Path
import sys, tempfile, gzip, hashlib, json, shutil
import numpy as np
import mujoco as mj
HERE=Path(__file__).resolve().parent
OUT=HERE.parents[1]/'docs/lab/sharpa-general'
import struct
def checkpoints(base):
    return {base[i:i+32]:i for i in range(0,len(base)-32,32)}

def delta(base, anchors, data):
    # Reuse identical runs despite shifts in the per-model buffer offsets.
    patch=bytearray()
    i=j=0
    while i+32<=len(data):
        p=anchors.get(data[i:i+32])
        if p is None:
            i+=1
            continue
        while i>j and p and base[p-1]==data[i-1]:
            i-=1
            p-=1
        if i>j:
            patch+=struct.pack('<iI',-1,i-j)+data[j:i]
        n=32
        for stride in [65536,1024,64,1]:
            while i+n+stride<=len(data) and data[i+n:i+n+stride]==base[p+n:p+n+stride]:
                n+=stride
        patch+=struct.pack('<iI',p,n)
        i+=n
        j=i
    if j<len(data):
        patch+=struct.pack('<iI',-1,len(data)-j)+data[j:]
    return bytes(patch)


def recover(m,k):
 ad=m.mesh_bvhadr[k];n=m.mesh_bvhnum[k]
 x=m.bvh_aabb[ad:ad+n]
 y=x.copy()
 bounds=np.c_[x[:,:3]-x[:,3:],x[:,:3]+x[:,3:]]
 v=m.mesh_vert[m.mesh_vertadr[k]:m.mesh_vertadr[k]+m.mesh_vertnum[k]].astype('d')
 xyz=np.c_[v,v]
 child=m.bvh_child[ad:ad+n]
 leaf=m.bvh_nodeid[ad:ad+n]
 ids=np.flatnonzero(leaf>=0)
 faces=m.mesh_face[m.mesh_faceadr[k]+leaf[ids]]
 for i in range(6):
  col=v[faces,i%3]
  p=np.argmin(col,axis=1) if i<3 else np.argmax(col,axis=1)
  xyz[faces[np.arange(len(ids)),p],i]=bounds[ids,i]
 y[ids,:3]=np.min(xyz[faces,:3],axis=1)
 y[ids,3:]=np.max(xyz[faces,3:],axis=1)
 for i in np.flatnonzero(leaf<0)[::-1]:
  l,r=child[i];y[i,:3]=np.minimum(y[l,:3],y[r,:3]);y[i,3:]=np.maximum(y[l,3:],y[r,3:])
 z=np.c_[(y[:,:3]+y[:,3:])*.5,(y[:,3:]-y[:,:3])*.5]
 return (xyz.view('u8')^np.c_[v,v].view('u8')).tobytes(),(x.view('u8')^z.view('u8')).tobytes()


def compact(m,raw,first):
    # The object subtree stores center and half-size, derived from min/max.
    # Predict bounds from leaf vertices and child pairs. Keep every bit of
    # the residual so that scene reconstruction is lossless on all platforms.
    def offset(arr):
        pos=raw.index(arr.tobytes())
        if np.shares_memory(arr,m.bvh_aabb): assert raw.find(arr.tobytes(),pos+1)<0
        return pos
    fields=[offset(a) for a in (m.bvh_aabb,m.bvh_nodeid,m.bvh_child,m.mesh_vert,m.mesh_face)]
    parts=[]
    rebuilt=bytearray(raw)
    for k in range(first,m.nmesh):
        i=int(m.mesh_bvhadr[k])
        start=fields[0]+48*i
        xyz,residual=recover(m,k)
        rebuilt[start:start+len(residual)]=residual
        parts.append([i,int(m.mesh_bvhnum[k]),int(m.mesh_vertadr[k]),int(m.mesh_vertnum[k]),int(m.mesh_faceadr[k])])
        rebuilt.extend(xyz)
    return bytes(rebuilt),[fields,parts]


def sha(b):
    return hashlib.sha256(b).hexdigest()

def save(name, b):
    (OUT/name).write_bytes(gzip.compress(b, mtime=0))
    return [len(b),sha(b)]

def verify(src):
    assert (mj.__version__,np.__version__)==('3.6.0','1.26.4')
    manifest=(src/'environment.json').read_bytes()
    assert sha(manifest)=='d397554063acd2dda67f393fa1bc5f831635aa8a75be6af96c20c2e887fadef5'
    for f,d in json.loads(manifest)['sha256'].items():
        assert sha((src/f).read_bytes())==d, f
    assert sha((src/'freeze/nominal/policy.py').read_bytes())=='4a280f28ec2b17baf87f2d0b1a0babd88edb737575a935093ff8798511f99312'

def pack(src,temp):
    verify(src)
    sys.path.insert(0,str(src))
    from scene import cases,initial_pose
    from lift import Lift
    shared=gzip.decompress((OUT.parent/'sharpa/scene.bin').read_bytes())
    assert sha(shared)=='4a673713b10c00869a7b63678e05cb81491a4a7bf931ad570812e92380716bdb'
    fixtures={}
    anchors=checkpoints(shared)
    data=temp/'scene.mjb'
    for k in range(1,11):
        slot=f'D{k:02d}'
        settings=[(c,kind,pair) for c,kind,pair in cases() if c.slot==slot]
        assert len(settings)==25
        w=Lift(settings[0][0])
        m=w.model
        mj.mj_saveModel(m,str(data))
        raw=data.read_bytes()
        comp,bvh=compact(m,raw,int(m.geom_dataid[m.geom('part0').id]))
        diff=delta(shared,anchors,comp)
        print(slot,len(raw),len(diff),flush=True)
        obj=m.geom('part0').id
        shapes,meshes=[],{}
        for i in range(m.ngeom):
            if m.geom_group[i]==3 or m.geom_type[i]==0:continue
            key=int(m.geom_dataid[i])
            assert key>=0
            meshes[key]=[int(m.mesh_vertnum[key]),int(m.mesh_facenum[key])]
            mat=m.geom_matid[i]
            rgba=m.geom_rgba[i] if mat<0 else m.mat_rgba[mat]
            shapes.append(dict(i=i,type=int(m.geom_type[i]),mesh=key,color=rgba.tolist()))
        parts=w.shapes[1:]
        points=b''.join(v.astype('<f8').tobytes() for i,v,_ in parts)
        poses=[]
        for case,kind,pair in settings:
            q=initial_pose(case,w.spec,m.body_ipos[w.body])
            w.reset(case)
            assert np.array_equal(q,w.data.qpos[29:])
            poses.append([*q])
        meta=dict(table=w.table,bvh=bvh,rawSize=len(comp),cube=obj,body=w.body,parts=[[i,len(v)] for i,v,_ in parts],
                  shapes=shapes,meshes=meshes,poses=poses,originZ=w.spec['com_z'])
        head=json.dumps(meta,separators=(',',':')).encode()
        payload=save(slot+'.bin',head+points+diff)
        fixtures[slot]=dict(pack=payload,header=len(head),vertices=len(points),model=[len(raw),sha(raw)])
    (OUT/'fixtures.js').write_text('export const fixtures='+json.dumps(fixtures,indent=2)+';\n')
    for f in ['LICENSE.txt','NOTICE.txt','Apache-2.0.txt']:
        shutil.copyfile(src/f,OUT/f)
    shutil.copyfile(src/'freeze/nominal/policy.py',OUT/'policy.py.txt')
    shutil.copyfile(src/'lift.py',OUT/'lift.py.txt')
    shutil.copyfile(src/'objects.csv',OUT/'objects.csv')
    shutil.copyfile(src/'development.csv',HERE/'development.csv')

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as d:
        pack(Path(sys.argv[1]).resolve(),Path(d))
