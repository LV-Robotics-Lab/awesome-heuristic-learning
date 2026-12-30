"""Lossless encoding for mesh-heavy MuJoCo binary models."""
import gzip
from hashlib import sha256
import io

import numpy as np


def pack(model, binary):
    # The bounding boxes of individual mesh triangles and their parents
    # account for almost half the MJB. Predict them from the indexed faces.
    # Store every omitted bit in the two XOR streams. Reconstruct the digest
    # of the whole, untouched MJB before letting MuJoCo load it.
    m = model
    first = int(m.mesh_bvhadr[0])
    trees = np.repeat(np.arange(m.nmesh), m.mesh_bvhnum)
    q = m.bvh_aabb[first:]
    assert len(q) == len(trees)
    ids = m.bvh_nodeid[first:]
    leaf = np.flatnonzero(ids >= 0)
    index = trees[leaf]
    faces = m.mesh_vertadr[index, None] + m.mesh_face[m.mesh_faceadr[index]+ids[leaf]]

    # Keep a high-precision estimate of vertex coordinates at triangle extrema.
    # m.mesh_vert is float32 while the bounds in the file are float64.
    points = m.mesh_vert.astype('<f8')
    corners = points[faces]
    for j in range(3):
        for sign, fn in [(1, np.argmax), (-1, np.argmin)]:
            axis = fn(corners[:, :, j], axis=1)
            indices = faces[np.arange(len(leaf)), axis]
            # Choose the last face referencing each vertex, even when NumPy
            # changes the iteration order of an advanced assignment.
            _, pos = np.unique(indices[::-1], return_index=True)
            pick = len(leaf)-1-pos
            k = leaf[pick]
            points[indices[pick], j] = q[k, j]+sign*q[k, j+3]
    delta = points.view('<u8') ^ m.mesh_vert.astype('<f8').view('<u8')

    bounds = np.empty_like(q)
    triangles = points[faces]
    bounds[leaf, :3] = triangles.min(1)
    bounds[leaf, 3:] = triangles.max(1)
    depth = m.bvh_depth[first:]
    offsets = m.mesh_bvhadr[trees]-first
    for d in range(depth.max(), -1, -1):
        inner = np.flatnonzero((depth == d) & (ids < 0))
        l, r = (offsets[inner, None]+m.bvh_child[first+inner]).T
        assert (l > inner).all() and (r > inner).all()
        bounds[inner, :3] = np.minimum(bounds[l, :3], bounds[r, :3])
        bounds[inner, 3:] = np.maximum(bounds[l, 3:], bounds[r, 3:])
    lo, hi = bounds[:, :3], bounds[:, 3:]
    center = np.column_stack(((hi+lo)*.5, (hi-lo)*.5))
    residual = center.view('<u8') ^ q.view('<u8')

    start = binary.index(q.tobytes())
    end = start+q.nbytes
    def offset(field):
        addr = binary.index(field.tobytes())
        assert (addr+field.nbytes <= start) or (addr >= end)
        return addr

    metadata = dict(size=len(binary), model=sha256(binary).hexdigest(),
                    bounds=start, child=offset(m.bvh_child[first:]),
                    leaf=offset(ids), vertex=offset(m.mesh_vert), face=offset(m.mesh_face),
                    vertices=m.nmeshvert, nodes=len(q),
                    trees=np.column_stack((m.mesh_bvhadr-first, m.mesh_bvhnum,
                                           m.mesh_vertadr, m.mesh_faceadr)).tolist())
    stream = io.BytesIO()
    with gzip.GzipFile(filename='', fileobj=stream, mode='wb', mtime=0, compresslevel=6) as f:
        f.write(binary[:start])
        f.write(binary[end:])
        for block in [delta, residual]:
            f.write(block.view('u1').reshape(-1, 8).T.tobytes())
    return metadata, stream.getvalue()
