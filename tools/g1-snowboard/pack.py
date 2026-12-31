"""Package only the 59 BSD-3-Clause Unitree meshes named by the release.

Never copy the project's MJCF or Python files into the public mesh package.
"""
from pathlib import Path
import hashlib
import gzip
import json
import re
import sys
import struct

def digest(content):
    return hashlib.sha256(content).hexdigest()


def pack_stl(data):
    # Keep every byte, including the source normals. Vertex triples are
    # indexed by first use. Consecutive indices are stored as signed deltas.
    faces = struct.unpack_from("<I", data, 80)[0]
    if len(data) != 84+50*faces or any(data[132::50]) or any(data[133::50]):
        raise ValueError("Expected binary STL without attributes")
    vertices, normals, indices = {}, bytearray(), bytearray()
    last = 0
    for offset in range(84, len(data), 50):
        normals.extend(data[offset:offset+12])
        for j in (12, 24, 36):
            xyz = data[offset+j:offset+j+12]
            i = vertices.setdefault(xyz, len(vertices))
            delta = i-last
            last = i
            value = 2*abs(delta) - int(delta < 0)
            while value >= 128:
                indices.append(128+(value & 127))
                value >>= 7
            indices.append(value)
    header = data[:84] + struct.pack("<II", len(vertices), len(indices))
    return header + b"".join(vertices) + b"".join(normals[i::12] for i in range(12)) + indices


def pack(src, dest):
    assets = Path(src) / 'assets'
    out = Path(dest)
    sums = (assets / "SHA256SUMS").read_bytes()
    if digest(sums) != "e0019315e42d56fd036f399c49683503a35f9a93de17d39b90a3a153ba0dd3cc":
        raise ValueError('Expected the original manifest')
    notice = (assets / "LICENSE.unitree").read_bytes()
    if digest(notice) != "84aac59fd3246e3ddc49d1387644e8fcf43b0def4f0b9fe687f372e90446df2d":
        raise ValueError('Expected the Unitree notice')
    raw, packed = bytearray(), bytearray()
    meshes = {}
    for row in sums.decode().splitlines():
        sha, path = row.split("  ", 1)
        if path == 'g1.xml':
            continue
        if not re.fullmatch(r"meshes/[A-Za-z0-9_]+\.STL", path):
            raise ValueError(path)
        data = (assets / path).read_bytes()
        if digest(data) != sha or path in meshes:
            raise ValueError(path)
        meshes[path] = [len(raw), len(data)]
        raw.extend(data)
        packed.extend(pack_stl(data))
    assert len(meshes) == 59
    out.mkdir(parents=True, exist_ok=True)
    (out/"UNITREE-LICENSE.txt").write_bytes(notice)
    (out/"meshes.bin").write_bytes(gzip.compress(packed, 6, mtime=0))
    manifest = {'packed': digest(packed), 'sha256': digest(raw), 'length': len(raw), 'meshes': meshes}
    (out/"meshes.json").write_text(json.dumps(manifest, indent=2) + '\n')


if __name__=="__main__":
    pack(*sys.argv[1:])
