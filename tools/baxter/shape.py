"""Pack both the visual and collision URDF, keeping the original joint order."""
import xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation

ORDER = [side+'_'+name for side in ('left','right') for name in ('s0','s1','e0','e1','w0','w1','w2')]

def vec(node,key):return np.fromstring(node.get(key,'0 0 0'),sep=' ') if node is not None else np.zeros(3)

def at(node):
    result=np.eye(4)
    item=node.find('origin')
    result[:3,3]=vec(item,'xyz')
    result[:3,:3]=Rotation.from_euler('xyz',vec(item,'rpy')).as_matrix()
    return result

def chain(robot):
    model=ET.parse(robot)
    def subtree(key):
        link=model.find(f'link[@name="{key}"]')
        for joint in model.findall('joint'):
            if joint.find('parent').get('link')!=key: continue
            child=joint.find('child').get('link')
            name=joint.get('name')
            index=ORDER.index(name) if name in ORDER else -1
            if index!=-1:assert list(vec(joint.find('axis'),'xyz'))==[0,0,1]
            yield key,child,index,at(joint),model.find(f'link[@name="{child}"]')
            yield from subtree(child)
    return list(subtree('base'))

def forward(nodes,angles):
    world={'base':np.eye(4)}
    for parent,name,i,m,_ in nodes:
        frame=world[parent]@m
        if i!=-1:
            frame[:3,:3]=frame[:3,:3]@Rotation.from_euler('z',angles[i]).as_matrix()
        world[name]=frame
    return world

def representation(vamp):
    body=chain(vamp/'resources/baxter/baxter.urdf')
    hull=chain(vamp/'resources/baxter/baxter_spherized.urdf')
    return body,hull

def spheres(nodes,world):
    result=[]
    for _,name,i,_,link in nodes:
        for item in link.findall('collision'):
            s=item.find('geometry/sphere')
            if s is not None:
                result.append((name,[(world[name]@at(item))[j,3] for j in range(3)]+[float(s.get('radius'))]))
    return result
def bake(vamp,out):
    import fast_simplification as fast
    import collada, json
    body,hull=representation(vamp)
    root=vamp/'resources/baxter'
    payload=bytearray()
    pieces={}
    def load(file):
        key=file.stem
        if key in pieces:return key
        mesh=collada.Collada(str(file))
        assert mesh.assetInfo.upaxis=="Z_UP" and mesh.assetInfo.unitmeter==1
        parts=[]
        for geom in mesh.scene.objects('geometry'):
            for face in geom.primitives():
                if isinstance(face,collada.lineset.BoundLineSet):continue
                tri=face.triangleset()
                faces=tri.vertex_index
                indices,faces=np.unique(faces.ravel(),return_inverse=True)
                points=np.asarray(tri.vertex[indices],np.float64)
                faces=faces.astype(np.int32).reshape(-1,3)
                rgb=tri.material.effect.diffuse
                assert len(rgb)==4
                # Preserve small material boundaries, simplify the largest surfaces.
                limit=max(500,min(round(len(faces)*.42),9800 if key in ('base_link','PEDESTAL') else 5200))
                if len(faces)>limit:
                    points,faces=fast.simplify(points,faces,target_count=limit)
                assert len(points)<65536 and faces.min()>=0 and faces.max()<len(points)
                pos=len(payload)
                payload.extend(points.astype('<f4').tobytes())
                payload.extend(faces.astype('<u2').tobytes())
                if len(payload)%4:payload.extend(bytes(4-len(payload)%4))
                parts.append([pos,len(points),len(faces),*np.round(rgb[:3],6)])
        pieces[key]=parts
        return key
    def flat(a):return a.T.ravel().round(12).tolist()
    joints=[]
    for parent,name,index,mat,link in body:
        item=[parent,name,index,flat(mat)]
        for v in link.findall('visual'):
            mesh=v.find('geometry/mesh')
            if mesh is None:
                assert name=='display'
                key=vec(v.find('geometry/box'),'size').tolist()
            else:key=load(root/mesh.get('filename'))
            item.append([key,flat(at(v))])
        joints.append(item)
    hulls=spheres(hull,forward(body,np.zeros(14)))
    assert len(hulls)==75
    shape={'joints':joints,'parts':pieces,'order':ORDER}
    out.mkdir(exist_ok=True,parents=True)
    (out/'baxter.bin').write_bytes(payload)
    (out/'model.json').write_text(json.dumps(shape,separators=(',',':'))+'\n')
    print(len(payload),'bytes',sum(p[2] for stack in pieces.values() for p in stack),'triangles before instancing')

if __name__=='__main__':
    import sys
    bake(*map(Path,sys.argv[1:]))
