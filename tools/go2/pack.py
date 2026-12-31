
"""Pack the BSD display meshes. All contact geometry stays in the unchanged XML."""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import struct


HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1]/'docs/lab/go2'


def pack(model):
    frozen = json.loads((HERE/'visuals.json').read_text())
    parts = {}
    output = bytearray()
    for path, digest in frozen['files'].items():
        raw = (model/path).read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f'Wrong mesh or model at {path}')
        if not path.endswith('.obj'):
            continue
        xyz, normals, order = [], [], []
        for line in raw.splitlines():
            if line.startswith(b'v '):
                xyz.append(tuple(round(float(x)*50000) for x in line.split()[1:]))
            if line.startswith(b'vn '):
                normals.append(tuple(round(float(x)*127) for x in line.split()[1:]))
            if line.startswith(b'f '):
                corners = line.split()[1:]
                if len(corners)!=3:
                    raise ValueError('Expected triangles')
                for entry in corners:
                    v, _, n=entry.split(b'/')
                    order.append((int(v)-1,int(n)-1))
        # Use exact author normals at the original triangulation. Quantize only
        # the display data. Keep the visual transforms in the separate XML.
        start=len(output)
        indices, vertices, ids = [], [], {}
        for a,b in order:
            coords = xyz[a]+normals[b]
            if coords not in ids:
                ids[coords] = len(vertices)
                vertices.append(coords)
            indices.append(ids[coords])
        for v in vertices:
            output.extend(struct.pack('<3h3b',*v))
        prev=0
        for index in indices:
            delta=index-prev
            n=(delta<<1)^(delta>>31)
            while n>127:
                output.append((n&127)|128)
                n>>=7
            output.append(n)
            prev=index
        parts[Path(path).stem]=[start,len(vertices),len(indices)]
    return parts,bytes(output)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model',type=Path,help='The unitree_go2 directory of MuJoCo Menagerie')
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    parts,raw=pack(args.model)
    metadata=dict(parts=parts,sha256=hashlib.sha256(raw).hexdigest())
    archive=OUTPUT/'parts.bin'
    print(metadata['sha256'],len(raw),'bytes',sum(t[2]//3 for t in parts.values()),'triangles')
    if args.write:
        archive.write_bytes(gzip.compress(raw,mtime=0))
        (OUTPUT/'parts.json').write_text(json.dumps(metadata,indent=2)+'\n')
        (OUTPUT/'go2.xml').write_bytes((args.model/'go2.xml').read_bytes())
        (OUTPUT/'UNITREE-LICENSE.txt').write_bytes((args.model/'LICENSE').read_bytes())
    else:
        if gzip.decompress(archive.read_bytes())!=raw:
            raise ValueError('Different display data')
        assert json.loads((OUTPUT/'parts.json').read_bytes())==metadata
        assert (OUTPUT/'go2.xml').read_bytes()==(args.model/'go2.xml').read_bytes()
        assert (OUTPUT/'UNITREE-LICENSE.txt').read_bytes()==(args.model/'LICENSE').read_bytes()


if __name__=='__main__':
    main()
