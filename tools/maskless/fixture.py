"""Recover the exact puck camera and its held-out labels without a GPU."""
from pathlib import Path
import argparse
import hashlib
import json
import zlib

HERE=Path(__file__).resolve().parent
LAB=HERE.parents[1]/'docs/lab/maskless'
TRUTH=HERE/'rink-labels.z'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def camera():
    table=json.loads((LAB/'inputs.json').read_text())['rink']
    archive=(LAB/'rink.bin').read_bytes()
    assert sha(archive)==table['sha256']
    seed=zlib.decompress(archive[:table['seedSize']])
    assert sha(seed)==table['seedHash']
    return table,archive,seed


def store(folder,output):
    table,_,seed=camera()
    pixels=table['width']*table['height']
    labels=[]
    for i,(_,_,digest) in enumerate(table['frames']):
        assert sha((folder/f'{i:02d}.rgb').read_bytes())==digest
        mask=(folder/f'{i:02d}.mask').read_bytes()
        assert len(mask)==pixels and set(mask)=={0,1,2}
        if i==0:
            assert mask==seed
        else:
            labels.append(mask)
    output.write_bytes(zlib.compress(b''.join(labels),9))


def extract(folder):
    table,archive,seed=camera()
    pixels=table['width']*table['height']
    labels=seed+zlib.decompress(TRUTH.read_bytes())
    assert sha(labels)=='0736ea2985be158f38ddc500b6732b8bdc8398ae2a17a9900acf95b1bbd4e00a'
    assert len(labels)==pixels*len(table['frames'])
    folder.mkdir(parents=True)
    for i,(off,n,digest) in enumerate(table['frames']):
        rgb=zlib.decompress(archive[off:off+n])
        assert sha(rgb)==digest
        (folder/f'{i:02d}.rgb').write_bytes(rgb)
        (folder/f'{i:02d}.mask').write_bytes(labels[i*pixels:(i+1)*pixels])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--record',type=Path,help='Store the held-out MuJoCo body ID maps from a fresh render.')
    args=parser.parse_args()
    if args.record:
        store(args.folder,args.record)
    else:
        extract(args.folder)
