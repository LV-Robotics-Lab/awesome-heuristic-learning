"""Compile grasp scenes and shared calibration. No poses after reset or policy outputs."""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import shutil
import struct
import sys

import numpy as np

REV = '87fed3d84505bce26dd6544172fc068b691a1d6f'
POLICY = '4bdbc9e1ce235ea569d1a0a88a63c5fd796094741d9a9e261bcc1717832b210f'
TARGET = Path(__file__).resolve().parents[2]/'docs/lab/nero'
SCENES = [('impact', 12), ('test', 42), ('difficult', 12), ('stream', 12), ('live', 12),
          ('desk', 12), ('tight', 12), ('dev', 42)]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def delta(base, scene):
    """Copy long unchanged ranges (the mesh, face, and BVH arrays) from the arm."""
    unit = 8192
    chunks = []
    i = 0
    while i < len(scene):
        # Search via anchors in the scene. Nearly all long arrays are unchanged.
        if i + unit > len(scene):
            chunks.append((i, -1, len(scene)-i))
            break
        key = scene[i:i+unit]
        p = base.find(key)
        if p < 0:
            chunks.append((i, -1, unit))
            i += unit
            continue
        n = unit
        while scene[i+n:i+n+unit] and scene[i+n:i+n+unit] == base[p+n:p+n+unit]:
            n += min(unit,len(scene)-i-n)
        chunks.append((i,p,n))
        i += n
    data = bytearray()
    for i,p,n in chunks:
        data.extend(struct.pack('<iI',p,n))
        if p < 0:
            data.extend(scene[i:i+n])
    return bytes(data)


def archive(out, key, chunk):
    (out/(key+'.bin')).write_bytes(gzip.compress(chunk, compresslevel=6, mtime=0))
    return [len(chunk),sha(chunk)]


def vector(a):
    return np.asarray(a).tolist()


def pack(source, out=TARGET):
    sys.path.insert(0,str(source.resolve()))
    from sim.scene import HOME, BIN, INSIDE, RIM, compile_model, mj
    from sim.cases import layout, sample

    assert mj.__version__=='4.2.0'
    out.mkdir(exist_ok=True,parents=True)
    policy=(source/'sim/policy.py').read_bytes()
    assert len(policy)==14098 and sha(policy)==POLICY
    (out/'policy.py.txt').write_bytes(policy)
    for f in ('LICENSE','THIRD_PARTY.md','licenses/agx_arm_urdf.txt','licenses/piper_ros.txt'):
        (out/f).parent.mkdir(exist_ok=True)
        shutil.copyfile(source/f,out/f)
    def binary(m):
        b=np.zeros(mj.mj_sizeModel(m), np.uint8)
        mj.mj_saveModel(m,buffer=b)
        return b.tobytes()
    arm,_=compile_model(())
    base=binary(arm)
    book={'revision':REV,'sha':POLICY,'home':vector(HOME),'bin':vector([*BIN,RIM]),
          'inside':vector(INSIDE),'arm':archive(out,'arm',base),
          'gripper':arm.body('gripper_base').id,'box':arm.body('bin').id,'scenes':{}}
    for key,seed in SCENES:
        parts,noise = sample(seed,key) if key in ('test','dev') else (layout(key),.0003)
        m,d=compile_model(parts)
        blob=binary(m)
        op=delta(base,blob)
        clip=archive(out,key,op)
        flights=[]
        objects=[]
        for part in parts:
            label=str(part.name)
            flex=mj.mj_name2id(m,mj.mjtObj.mjOBJ_FLEX,label)
            if flex>=0:
                objects.append(dict(name=label,flex=flex,begin=int(m.flex_vertadr[flex]),
                                    n=int(m.flex_vertnum[flex]),radius=float(m.flex_radius[flex]),
                                    color=vector(m.flex_rgba[flex])))
                continue
            i=m.body(label).id
            shapes=np.flatnonzero((m.geom_bodyid==i)&(m.geom_contype!=0))
            radius=max(np.linalg.norm(m.geom_pos[g])+m.geom_rbound[g] for g in shapes)
            objects.append(dict(name=label,body=i,geoms=vector(shapes),radius=radius))
            if not part.release:
                continue
            dt=m.opt.timestep
            start=round(part.release/dt)
            ticks=round(.024/dt)
            R=d.ximat[i].reshape(3,3)
            torque=R@(m.body_inertia[i]*R[2])*part.spin
            impulse=np.r_[m.body_mass[i]*np.array(part.velocity),torque]/(dt*ticks)
            flights.append(dict(body=i,start=start,ticks=ticks,weight=m.body_mass[i]*9.81,force=vector(impulse)))
        cam=m.camera('wrist').id
        book['scenes'][key]=dict(seed=seed,sigma=noise,delta=clip,binary=[len(blob),sha(blob)],objects=objects,
             camera=cam,focal=270/np.tan(np.deg2rad(m.cam_fovy[cam]/2)),near=m.vis.map.znear*m.stat.extent,
             far=m.vis.map.zfar*m.stat.extent,slices=m.vis.quality.numslices,stacks=m.vis.quality.numstacks,
             pads=[m.geom(x).id for x in ('pad1','pad2')],flights=flights,initial=vector(d.qpos[:9]))
        print(key,len(blob),len(op),(out/(key+'.bin')).stat().st_size,flush=True)
    (out/'fixtures.js').write_text('export const fixtures='+json.dumps(book,indent=2)+';\n')


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('source',type=Path)
    cli.add_argument('--out',type=Path,default=TARGET)
    args=cli.parse_args()
    pack(args.source,args.out)
