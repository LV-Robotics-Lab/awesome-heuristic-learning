"""Pack the pinned recording and the WASI build. Run from the gallery root."""
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial.transform import Rotation

root, wasm = map(Path, sys.argv[1:])
out = Path('docs/lab/g1-wbc')
log = root / 'data/g1-walking.npz'
report = json.loads((root / 'reports/reference/hardware.json').read_text())
sha = '42b3141eac8be0b60760e02482e30dc8bb58161f'
assert hashlib.sha256(log.read_bytes()).hexdigest() == report['dataset_sha256'] == '3befc88b47fae5d350201c903cc5afe35303fe66fbb81fda4588376eb629dfde'
a = np.load(log, allow_pickle=False)
imu = Rotation.from_quat(a['imu_xyzw'])
rotation = imu.as_matrix()
yaw = np.arctan2(rotation[:, 1, 0], rotation[:, 0, 0])
feed = np.column_stack([a['q'], a['dq'], a['gyro'], -rotation[:, 2], yaw,
                        a['command'], a['pose'], a['arm_reference']])
assert feed.shape == (22217, 86)
t = a['time_ns'] * 1e-9
xy = [np.interp(t, a['odom_time_s'], v) for v in a['odom_xy_yaw'].T[:2]]
body = (Rotation.from_euler('z', -yaw[0]) * imu).as_quat()
rows = np.column_stack([feed, body, *xy, t]).astype('<f4')
reference = (a['policy_target'].astype('<f4').tobytes() +
             a['write_tick'].astype('<i4').tobytes() +
             a['write_target'].astype('<f4').tobytes())
digests = {}
for path, data in [('input.bin', gzip.compress(rows.tobytes(), mtime=0)),
                   ('references.bin', gzip.compress(reference, mtime=0)),
                   ('wbc.bin', wasm.read_bytes()),
                   ('controller.cpp.txt', (root / 'native/src/controller.cpp').read_bytes())]:
    (out / path).write_bytes(data)
    digests[path] = hashlib.sha256(data).hexdigest()
manifest = dict(sha=sha, digests=digests, ticks=len(t), writes=len(a['write_tick']),
                episodes=report['episodes'])
(out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
