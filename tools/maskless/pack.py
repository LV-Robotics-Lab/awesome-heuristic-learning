"""Pack only original camera inputs and the one indexed label map at frame zero."""
from pathlib import Path
import argparse
import hashlib
import json
import zlib

import numpy as np
from PIL import Image

LAB=Path(__file__).resolve().parents[2]/'docs/lab/maskless'
PUMA='adc7d4cd26b7b7592d37f0bea97dbfb8b3990281'
TRACK='306994860edf42668151c2e1e3fcf6d4d14b67cc'
SHAS={
    'kernel.py':'82348e370550e827d077b2b2880da5f21c9e2e419c01fdd1c55530bcc9867387',
    'kernel_readable.py':'c0ee8f6127dd39691a336606ce68e6c064d0b0348ad1d9ef178c1ad3c3d0e83c',
    'refine.py':'aeef39640e934e554435b02da8cc549560f5fc08f7536559bacf3420307ded84',
    'refine_readable.py':'3ce1a863dcc56205f0c432174a84168f693e184cf53379c2f5f15a1ea66f14a8',
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load_camera(folder,clip,index):
    if clip=='rink':
        data=(folder/f'{index:02d}.rgb').read_bytes()
        return np.frombuffer(data,'u1').reshape(360,640,3)
    with Image.open(folder/'JPEGImages'/f'frame_{index:06d}.jpg') as x:
        return np.asarray(x.convert('RGB'))


def annotation(folder,clip,index):
    if clip=='rink':
        data=(folder/f'{index:02d}.mask').read_bytes()
        return np.frombuffer(data,'u1').reshape(360,640)
    with Image.open(folder/'Annotations'/f'frame_{index:06d}.png') as x:
        return np.asarray(x)


def pack(folder,clip,out):
    seed=annotation(folder,clip,0)
    height,width=seed.shape
    assert seed.dtype==np.uint8
    assert set(np.unique(seed))==({0,1,2} if clip=='rink' else {0,1})
    # Keep the PUMaVOS PNG and JPEG files byte-for-byte intact.
    raw=bytearray(zlib.compress(seed,9) if clip=='rink' else
                  (folder/'Annotations/frame_000000.png').read_bytes())
    start=len(raw)
    frames=[]
    for i in range(60):
        rgb=load_camera(folder,clip,i)
        assert rgb.shape==(height,width,3)
        payload=(zlib.compress(rgb,6) if clip=='rink' else
                 (folder/'JPEGImages'/f'frame_{i:06d}.jpg').read_bytes())
        frames.append([len(raw),len(payload),sha(rgb)])
        raw.extend(payload)
    (out/(clip+'.bin')).write_bytes(raw)
    index={'seedSize':start,'seedHash':sha(seed),'width':width,'height':height,'objects':int(seed.max()),
           'frames':frames,'encoding':'rgb-deflate' if clip=='rink' else 'jpeg','sha256':sha(raw)}
    print(clip,len(raw),sha(raw))
    return index


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('xmem',type=Path)
    parser.add_argument('rink',type=Path)
    parser.add_argument('--out',default=LAB,type=Path)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    inputs={'rink':pack(args.rink,'rink',args.out),
            'chair':pack(args.xmem/'example_videos/chair','chair',args.out)}
    (args.out/'PUMaVOS-LICENSE.txt').write_bytes((args.xmem/'LICENSE_PUMaVOS').read_bytes().rstrip(b'\r\n')+b'\n')
    (args.out/'inputs.json').write_text(json.dumps(inputs,separators=(',',':'))+'\n')
