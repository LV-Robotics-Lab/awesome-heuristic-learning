"""Measure the native L25 pow inputs before reading any Omniglot data.

Every positive width and height possible on a 105 px canvas is included.
The two columns preserve the original array and scalar evaluation modes.
"""
from pathlib import Path
import argparse
import hashlib
import platform
import numpy as np
from anchors import powers


def build(dest):
    table=np.asarray(powers(),dtype="<f4")
    assert table.shape==(104,2) and table.nbytes==832
    # Test the powers through the whole arithmetic expression over all boxes,
    # including zero spans in one dimension. A one-point drawing is invalid.
    for width in range(105):
        for height in range(105):
            if width==height==0:
                continue
            size=np.array([width,height],np.float32)
            scale=np.maximum(size,1)**0.55 * size.max()**0.45
            recomputed=table[np.maximum(size,1).astype(np.intp)-1,0]*table[int(size.max())-1,1]
            assert np.array_equal(scale,recomputed)
    dest.write_bytes(table.tobytes())
    print(platform.system(),platform.machine(),np.__version__,hashlib.sha256(dest.read_bytes()).hexdigest())


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("output",type=Path)
    build(p.parse_args().output)
