"""Build a physics model, a synthetic target motion and lossless display meshes.

No controller outputs or physics trajectories are exported.
"""
import argparse
import ast
import io
import json
from pathlib import Path
import struct
import sys
import tempfile
from zipfile import ZipFile

import mujoco as mj
import numpy as np

from build import checksum, controller, manifest, OUT, save


def export(folder):
    assert mj.__version__ == "3.5.0" and np.__version__ == "2.2.6"
    controller(folder)
    sys.path.insert(0, str(folder))
    import demo
    import controller as g1

    model = demo.model()
    assert (model.nq, model.nv, model.nu, model.nbody) == (36, 35, 29, 31)
    with tempfile.TemporaryDirectory() as t:
        f = Path(t)/"g1.mjb"
        mj.mj_saveModel(model, str(f), None)
        save("model.bin", f.read_bytes())

    # Input file only. A separate instance will track this motion in the browser.
    q = demo.synthetic(g1.Controller().neutral)
    assert q.shape == (301, 36)
    save("goals.bin", q.astype("<f8").tobytes())
    viewer = (folder/"viewer.py").read_bytes()
    assert checksum(viewer) == "7e4140d51927546e043033a956fe626addc74a929f4d4554cd512223bd2a424f"
    parts = next(ast.literal_eval(n.value) for n in ast.parse(viewer).body
                 if isinstance(n, ast.Assign) and n.targets[0].id == "PARTS")
    store = io.BytesIO()
    meshes = []
    with ZipFile(folder/"assets/G1-meshes.zip") as z:
        for body, member, trim, offset in parts:
            stl = z.read(member)
            ntri, = struct.unpack_from("<I", stl, 80)
            assert 84 + ntri*50 == len(stl)
            points = np.ndarray((ntri, 3, 3), dtype="<f4", buffer=stl, offset=96,
                                strides=(50, 12, 4)).reshape(-1, 3)
            vertices, indices = np.unique(points, axis=0, return_inverse=True)
            assert len(vertices) < 65536
            assert np.array_equal(points, vertices[indices.ravel()])
            store.write(vertices.astype("<f4").tobytes())
            store.write(indices.astype("<u2").tobytes())
            if store.tell() % 4:
                store.write(b"\0\0")
            meshes.append([body, member, trim, list(map(float, offset.split())), len(vertices), ntri])
    save("mesh.bin", store.getvalue())
    desc = dict(joints=g1.JOINTS, parts=meshes, preview=g1.PREVIEW, dt=g1.DT)
    (OUT/"scene.json").write_text(json.dumps(desc, separators=(",", ":"))+"\n")
    manifest()
    print(len(parts), "parts", sum(e[-1] for e in meshes), "triangles")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tracker", type=Path)
    export(parser.parse_args().tracker.resolve())
