"""Export the small licensed demonstration from indexed, uncompressed ROS1 camera chunks."""
from hashlib import sha256
from pathlib import Path
import json
import struct
import subprocess
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BASE = 'https://www.diag.uniroma1.it/campus_train1/'
BAG = 'campus_train1_00.bag'
SIZE = 10742167369
CAMERA = '/camera_left/image_raw'
NS = 1_000_000_000

def u32(b, p=0):
    return struct.unpack_from('<I', b, p)[0]

def nano(b, p=0):
    sec, frac = struct.unpack_from('<II', b, p)
    return sec * NS + frac

def block(b, offset):
    start = offset + 4
    end = start + u32(b,offset)
    if end > len(b): raise ValueError('Truncated block')
    return b[start:end], end

def fields(data):
    out, off = {}, 0
    while off < len(data):
        h, off = block(data,off)
        key, value = h.split(b'=',1)
        out[key.decode()] = value
    return out

def records(data):
    off=0
    while off < len(data):
        head, off = block(data,off)
        body, off = block(data,off)
        yield fields(head),body

def archive_index(data, limit):
    routes, chunks = {}, []
    for h,raw in records(data):
        op=h['op'][0]
        if op==7:
            routes[u32(h['conn'])]=h['topic'].decode()
        elif op==6:
            start=struct.unpack('<Q',h['chunk_pos'])[0]
            counts=dict(struct.iter_unpack('<II',raw))
            chunks.append((start,nano(h['start_time']),counts))
    chunks.sort()
    out=[]
    for i,(pos,stamp,counts) in enumerate(chunks):
        end=chunks[i+1][0] if i+1<len(chunks) else limit
        for conn,n in counts.items():
            if routes[conn]==CAMERA:
                if n!=1: raise ValueError('Multiple left images in a single chunk')
                out.append((pos,end-pos,stamp,conn))
    return out

def image_from_chunk(b,conn):
    for head,block_data in records(b):
        if head['op']!=b'\x05':continue
        if head['compression']!=b'none': raise ValueError('Unsupported compression')
        for h,data in records(block_data):
            if h['op']!=b'\x02' or u32(h['conn'])!=conn:continue
            seq,stamp=u32(data),nano(data,4)
            frame,k=block(data,12)
            height,width=struct.unpack_from('<II',data,k)
            encoding,k=block(data,k+8)
            step=u32(data,k+1)
            plane,end=block(data,k+5)
            if end!=len(data) or step!=width:raise ValueError('Unexpected image format')
            meta={'seq':seq,'stamp_ns':stamp,'bag_ns':nano(h['time']),'frame':frame.decode(),
                  'width':width,'height':height,'encoding':encoding.decode(),'sha256':sha256(plane).hexdigest()}
            return meta,np.frombuffer(plane,np.uint8).reshape(height,width)
    raise ValueError('Missing image')

def demosaic(plane):
    # Reflect the edge without copying its nearest pixel twice. Integer
    # bilinear estimates, rounded half up, preserve the observed photosites.
    pad=np.pad(plane.astype(np.uint16),1,mode='reflect')
    h=(pad[1:-1,:-2]+pad[1:-1,2:])
    v=(pad[:-2,1:-1]+pad[2:,1:-1])
    x=(pad[:-2,:-2]+pad[:-2,2:]+pad[2:,:-2]+pad[2:,2:])
    center=pad[1:-1,1:-1]
    row,col=np.ogrid[:plane.shape[0],:plane.shape[1]]
    ry=(row%2)==0
    rx=(col%2)==0
    red=np.where(ry,np.where(rx,center,(h+1)//2),np.where(rx,(v+1)//2,(x+2)//4))
    blue=np.where(ry,np.where(rx,(x+2)//4,(v+1)//2),np.where(rx,(h+1)//2,center))
    green=np.where(ry==rx,(h+v+2)//4,center)
    rgb=np.stack([red,green,blue],axis=-1).astype('uint8')
    return Image.fromarray(rgb).resize((512,288),Image.Resampling.LANCZOS)

def extrinsic(calib):
    # Read just the 4x4 camera-to-body matrix, with no YAML object loader.
    import ast
    text=calib.decode().split('cam_l:\n  T_b:\n',1)[1]
    matrix=np.array([ast.literal_eval(row.strip()[2:]) for row in text.splitlines()[:4]])
    assert matrix.shape==(4,4) and abs(np.linalg.det(matrix)-1)<1e-6
    return matrix

def world_pose(v):
    x,y,z,w=v[3:]/np.linalg.norm(v[3:])
    pose=np.eye(4)
    pose[:3,:3]=[
        [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y)],
        [2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)],
        [2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]]
    pose[:3,3]=v[:3]
    return pose

REFERENCE=(
    ('gt.txt','campus_train1_gt.txt',None,1001969,'83d6259d9cb7067e39a5ee9f2433ef0336816b7d9144f42ce2531d585a06c2e2'),
    ('calib.yaml','vbr_calib.yaml',None,2603,'37c6d60a6d6ac854963c225458d2f38d5cfb49e2118bad8d9ce6c50e35f67873'),
    ('bag.prefix',BAG,0,16384,'8c38a9415e5d41198ac060e35b03e8f9bc778e6f91897e99740546240eba77cd'),
    ('index.bin',BAG,10741139192,1028177,'9b1e56210906007048a7218efced6a0ee2d94048a834b3ea67dbcc6b0098db9d')
)
def request(cache,name,file,start,n,expected=None):
    path=cache/name
    if path.exists():
        data=path.read_bytes()
    else:
        cmd=['curl','-fsSL','--max-time','60','--retry','2','--retry-all-errors','--max-filesize',str(n)]
        if start is not None:cmd+=['--range',str(start)+'-'+str(start+n-1)]
        data=subprocess.check_output(cmd+[BASE+file])
    if len(data)!=n or (expected and expected!=sha256(data).hexdigest()):
        raise ValueError('Unexpected source in '+name)
    if not path.exists():path.write_bytes(data)
    return data

def export(cache,output):
    import io
    from decimal import Decimal
    cache.mkdir(exist_ok=True,parents=True)
    output.mkdir(exist_ok=True,parents=True)
    gt,calib,header,index=[request(cache,*item) for item in REFERENCE]
    assert header.startswith(b'#ROSBAG V2.0')
    ptr=struct.unpack('<Q',fields(block(header,13)[0])['index_pos'])[0]
    assert ptr+len(index)==SIZE
    rows=archive_index(index,ptr)
    assert len(rows)==2791
    ref={}
    for row in gt.decode().splitlines()[1:]:
        if not row.strip():continue
        time,*values=row.split()
        ref[int(Decimal(time)*NS)]=[float(x) for x in values]
    E=extrinsic(calib)
    manifest={'sequence':'campus_train1','source':BASE+BAG,'camera':CAMERA,'license':'CC BY-SA 4.0',
              'gt':BASE+'campus_train1_gt.txt','calibration':BASE+'vbr_calib.yaml',
              'T_body_camera':E.tolist(),'frames':[]}
    known=ROOT/'docs/lab/swiftvo/vbr/frames.json'
    release=json.loads(known.read_text())['frames'] if known.exists() else None
    inv=None
    for i in range(430,455):
        pos,n,stamp,conn=rows[i]
        expected=None if release is None else release[i-430]['chunkSha']
        data=request(cache,f'chunk-{i:04d}.bin',BAG,pos,n,expected)
        meta,plane=image_from_chunk(data,conn)
        assert (meta['width'],meta['height'],meta['encoding'])==(1388,700,'bayer_rggb8')
        ts=meta['stamp_ns']
        assert ts==meta['bag_ns'] and ts in ref
        if i>430:assert abs(ts-manifest['frames'][-1]['stamp_ns']-50_000_000)<50_000
        body=ref[ts]
        T=world_pose(np.array(body))@E
        if inv is None:inv=np.linalg.inv(T)
        relative=inv@T
        camera=[relative[0,3],relative[2,3],np.arctan2(relative[0,2],relative[0,0])]
        img=demosaic(plane)
        blob=io.BytesIO()
        img.save(blob,format='PNG',compress_level=6)
        png=blob.getvalue()
        file=f'{i}.png'
        info={**meta,'index':i,'offset':pos,'size':n,'chunkSha':sha256(data).hexdigest(),
              'gt_lidar':body,'relative_camera_x_z_yaw':np.round(camera,12).tolist(),
              'file':file,'rgbSha':sha256(img.tobytes()).hexdigest(),'pngSha':sha256(png).hexdigest()}
        if release is not None:
            baseline=release[i-430]
            if baseline['rgbSha']!=info['rgbSha']:raise ValueError(file+' RGB mismatch')
            if not np.allclose(baseline['relative_camera_x_z_yaw'],camera,rtol=0,atol=2e-12):
                raise ValueError(file+' reference mismatch')
        (output/file).write_bytes(png)
        manifest['frames'].append(info)
    text=json.dumps(manifest,indent=2,ensure_ascii=False)+'\n'
    (output/'frames.json').write_text(text)
    print('manifest',sha256(text.encode()).hexdigest(),'frames',len(manifest['frames']))
    print('Final reference',manifest['frames'][-1]['relative_camera_x_z_yaw'])

if __name__=='__main__':
    import argparse
    cli=argparse.ArgumentParser()
    cli.add_argument('--cache',type=Path,required=True)
    cli.add_argument('--output',type=Path,required=True)
    args=cli.parse_args()
    export(args.cache,args.output)
