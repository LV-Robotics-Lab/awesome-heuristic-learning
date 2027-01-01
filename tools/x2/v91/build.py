"""Compile the public X2 plant, extract the original 35 surfaces and pack the two authored clips."""
import gzip
import hashlib
import json
from pathlib import Path
import sys

import mujoco as mj
import numpy as np

from portable import check_sources

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'docs/lab/x2/v91'
REV = '1ea3412d004e88407d7dc9efed5748ae3e58a94d'


def digest(data):
    return dict(size=len(data), sha=hashlib.sha256(data).hexdigest())


def pack(name, data):
    out = OUT / name
    if name == 'shell.bin':
        out = OUT.parent/name
        if gzip.decompress(out.read_bytes()) != data:
            raise ValueError("Expected the shared X2 body meshes")
    else:
        out.write_bytes(gzip.compress(data, mtime=0))
    print(name, out.stat().st_size, digest(data)['sha'])
    return digest(data)


def plant_data(m):
    blob = np.empty(mj.mj_sizeModel(m), np.uint8)
    mj.mj_saveModel(m, None, blob)
    readonly = ('body_geomadr', 'geom_priority', 'geom_bodyid', 'geom_contype', 'geom_conaffinity',
                'geom_size', 'jnt_range')
    fields = {k: getattr(m, k).tolist() for k in readonly}
    fields.update(bodies=[m.body(i).name for i in range(m.nbody)],
                  geoms=[m.geom(i).name for i in range(m.ngeom)],
                  signature=int(m.signature), cone=int(m.opt.cone), imu=m.site('imu_0').pos.tolist(), warnings=mj.mjtWarning.mjNWARNING.value,
                  bad=mj.mjtWarning.mjWARN_BADQACC.value,
                  shape=[int(getattr(m, k)) for k in ('nq', 'nv', 'nu', 'na', 'njnt', 'nbody', 'nsite', 'nflex', 'ngeom')])
    return blob.tobytes(), json.dumps(fields, separators=(',', ':')).encode()


def surfaces(m, nominal):
    assert [m.body(i).name for i in range(m.nbody)] == [nominal.body(i).name for i in range(nominal.nbody)]
    stream, shapes = bytearray(), []
    for i in np.flatnonzero(m.geom_type == mj.mjtGeom.mjGEOM_MESH):
        idx = m.geom_dataid[i]
        a, f = m.mesh_vertadr[idx], m.mesh_faceadr[idx]
        v = m.mesh_vert[a:a+m.mesh_vertnum[idx]].astype(float)
        faces = m.mesh_face[f:f+m.mesh_facenum[idx]]
        assert 0 <= faces.min() and faces.max() < len(v) < 65536
        mat = np.empty(9)
        mj.mju_quat2Mat(mat, m.geom_quat[i])
        # Fold the drawing-only local offset and orientation into each body-space shell.
        stream.extend((v @ mat.reshape(3, 3).T + m.geom_pos[i]).astype('<f4').tobytes())
        stream.extend(faces.astype('<u2').tobytes())
        stream.extend(bytes(-len(stream) % 4))
        shapes.append([int(m.geom_bodyid[i]), len(v), len(faces), *m.geom_rgba[i].astype(float).round(4).tolist()])
    assert len(shapes) == m.nmesh == 35
    return dict(**pack('shell.bin', bytes(stream)), shapes=shapes)


def main(path):
    assert mj.__version__ == '3.11.0'
    check_sources(path, True)
    sys.path.insert(0, str(path))
    from cbwbt import plant
    m = plant.build()
    model, config = plant_data(m)
    shell = surfaces(plant.build(visual=True), m)
    names = ('controllers/x2/controller.py controllers/x2/plan.c controllers/x2/estimator.c '
             'controllers/x2/launch.dat controllers/x2/rise.dat assets/x2.json cbwbt/__init__.py '
             'cbwbt/plant.py cbwbt/randomize.py cbwbt/motion.py cbwbt/sensors.py cbwbt/score.py cbwbt/evaluate.py '
             'examples/squat_and_reach.npz examples/dance.npz').split()
    parts = {k: (path/k).read_bytes() for k in names}
    assert sum(len(parts[k]) for k in names[:5]) == 91074
    parts.update({'model.mjb': model, 'model.json': config})
    files = dict(rev=REV, shell=shell, code=pack('code.bin', b''.join(parts.values())),
                 items={k: digest(v) for k, v in parts.items()},
                 wrappers={k: digest((OUT/k).read_bytes())['sha'] for k in ('bridge.py', 'trace.py')})
    (OUT/'assets.js').write_text('export const assets = ' + json.dumps(files, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
