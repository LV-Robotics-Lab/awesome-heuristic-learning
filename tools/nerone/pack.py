"""Compile the original 4.2.0 scenes as deltas against the existing NERO model."""
from pathlib import Path
import argparse
import csv
import gzip
import hashlib
import json
import os
import shutil
import struct
import sys
import numpy as np

REV = '4a94215ba64ddbe16759282a9296203275457b80'
POLICY = '38ed35cb1db0f5a51a9eb449e9a1b6faee064d972ba019abc710280b8aa61552'
KERNEL = 'c8d22becb5b3aaec3c07a57bb3b1beeb963d8a24ee6b43c07159296aa19e8ae1'
TARGET = Path(__file__).resolve().parents[2]/'docs/lab/nerone'
sha = lambda b: hashlib.sha256(b).hexdigest()
vector = lambda a: np.asarray(a).tolist()


def delta(base, scene):
    """Unchanged arrays in each MJB are ranges into the shared arm-only MJB."""
    unit = 512
    chunks = []
    i, j, prev = 0, 0, 0
    while i + unit <= len(scene):
        # Find an anchor close to the last offset. Extend both ways to the
        # exact byte where calibration and object data diverge.
        p = base.find(scene[i:i+unit], max(0,i+prev-512000), i+prev+100000)
        if p < 0:
            i += unit
            continue
        prev = p-i
        while i > j and p and base[p-1]==scene[i-1]:
            i -= 1
            p -= 1
        if i>j:
            chunks.append((j,-1,i-j))
        n = unit
        for stride in [65536,2048,128,1]:
            while i+n+stride<=len(scene) and scene[i+n:i+n+stride]==base[p+n:p+n+stride]:
                n += stride
        chunks.append((i,p,n))
        i += n
        j = i
    if j<len(scene):
        chunks.append((j,-1,len(scene)-j))
    data = bytearray()
    for i,p,n in chunks:
        data.extend(struct.pack('<iI',p,n))
        if p < 0:
            data.extend(scene[i:i+n])
    assert b"".join(scene[i:i+n] if p<0 else base[p:p+n] for i,p,n in chunks)==scene
    return bytes(data)


def pack(source, out, keys, common):
    source, out=source.resolve(), out.resolve()
    shared=gzip.decompress(common.read_bytes())
    os.chdir(source)
    sys.path.insert(0,str(source.resolve()))
    from sim.scene import HOME, BIN, INSIDE, RIM, compile_model, mj
    import sim.scene as model
    model.ROOT=Path(".")  # deterministic relative mesh names in the MJB
    from sim.panel import scene
    from sim.reel import sequence
    assert mj.__version__=='4.2.0'
    out.mkdir(exist_ok=True,parents=True)
    for name,n,h in [('one',8717,POLICY),('one_kernel',992,KERNEL)]:
        text=(source/f'sim/{name}.py').read_bytes()
        assert len(text)==n and sha(text)==h
        (out/f'{name}.py.txt').write_bytes(text)
    for f in ('LICENSE','THIRD_PARTY.md','licenses/agx_arm_urdf.txt','licenses/piper_ros.txt'):
        (out/f).parent.mkdir(exist_ok=True)
        shutil.copyfile(source/f,out/f)
    def binary(m):
        b=np.zeros(mj.mj_sizeModel(m), np.uint8)
        mj.mj_saveModel(m,buffer=b)
        return b.tobytes()
    arm,_=compile_model(())
    base=binary(arm)
    assert sha(shared)=='5fc478b55726147dd5c603b040b03a940700d45b3f3c76df6acb5a1fb0355604'
    assert vector(HOME)==[0.,-1.5009831567151235,0.,2.111848394913139,0.,0.,1.2217304763960306]
    assert vector([*BIN,RIM])==[-.435,.31,.122] and vector(INSIDE)==[.077,.082]
    assert arm.body('gripper_base').id==10 and arm.body('bin').id==14
    book={'revision':REV,'sha':POLICY,'kernel':KERNEL,'scenes':{}}
    patch=delta(shared,base)
    assert b"/Users/" not in base and b"/home/" not in base
    book["arm"]={"delta":[len(patch),sha(patch)],"binary":[len(base),sha(base)]}
    (out/"arm.bin").write_bytes(gzip.compress(patch,compresslevel=9,mtime=0))
    dev=next(csv.reader((source/'sim/results/search.csv').open()))[7:]
    assert len(dev)==48 and 'handle-8' in dev
    keys=keys or ['film','handle-8',*[f'fresh-{i}' for i in range(120)],*[k for k in dev if k!='handle-8']]
    for key in keys:
        parts,noise,seed=sequence(key) if key.startswith('film') else scene(key)
        m,d=compile_model(parts)
        blob=binary(m)
        op=delta(base,blob)
        clip=[len(op),sha(op)]
        payload=gzip.compress(op,compresslevel=9,mtime=0)
        (out/'scenes').mkdir(exist_ok=True)
        (out/'scenes'/(key+'.bin')).write_bytes(payload)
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
            links=[]
            for b in [i]+[b for b in range(m.nbody) if m.body(b).name.startswith(label+':')]:
                shapes=np.flatnonzero((m.geom_bodyid==b)&(m.geom_contype!=0))
                radius=max(np.linalg.norm(m.geom_pos[g])+m.geom_rbound[g] for g in shapes)
                links.append(dict(body=b,geoms=vector(shapes),radius=radius))
            assert len(links)<=2
            obj=dict(name=label,**links[0])
            if len(links)>1:
                obj['child']=links[1]
            if label in ('Knife','Scissors'):
                obj['scale']=part.scale
            objects.append(obj)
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
             pads=[m.geom(x).id for x in ('pad1','pad2')],shanks=[m.geom(x).id for x in ('shank1','shank2')],
             flights=flights,initial=vector(d.qpos[:9]))
        print(key,len(blob),len(op),len(payload),flush=True)
    (out/'fixtures.js').write_text('export const fixtures='+json.dumps(book,separators=(',',':'))+';\n')


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('source',type=Path)
    cli.add_argument('keys',nargs='*')
    cli.add_argument('--out',type=Path,default=TARGET)
    cli.add_argument('--common',type=Path,default=TARGET.parent/'nero'/'arm.bin')
    args=cli.parse_args()
    pack(args.source,args.out,args.keys,args.common)
