"""Obtain a separate baseline with the original socket-based simulator.

Use a private output folder. Native and browser trajectories stay there.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

import numpy as np

IDS = (48, 50, 54, 81)


def run(source, binary, output):
    sim = source.resolve() / 'simulation'
    script = sim / 'simulate.py'
    code = script.read_text()
    if sys.platform == 'darwin':
        # The 46-pose initialization message needs 11,424 bytes. The
        # default AF_UNIX datagram send limit on this host is smaller.
        marker = '    recorded, fault = [], None'
        assert code.count(marker) == 1
        code = code.replace(marker, '''    reference.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, 65536)
    reference_there.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 65536)
''' + marker)
    exe = 'import sys\n__file__=sys.argv.pop(1)\nexec(compile(sys.stdin.read(),__file__,"exec"))'
    for n in IDS:
        subprocess.run([sys.executable, '-c', exe, str(script), '--controller', str(binary.resolve()),
                        '--motion', 'dance_' + str(n), '--trace', str(output / f'native{n}.npz')],
                       input=code, text=True, cwd=sim, check=True)


def summarize(output):
    rows = {}
    for n in IDS:
        with np.load(output / f'native{n}.npz', allow_pickle=False) as f:
            pose, target = f['poses'], f['target']
            assert np.array_equal(f['joint_index'], np.arange(7, 31))
        assert pose.shape == target.shape and pose.shape[1] == 31
        assert np.isfinite(pose).all() and np.isfinite(target).all()
        error = np.degrees(np.abs(pose[:, 7:] - target[:, 7:]).mean())
        rows[n] = dict(samples=len(pose), seconds=len(pose)/50, meanJointErrorDeg=float(error),
                       poseSHA256=hashlib.sha256(pose.astype('<f8').tobytes()).hexdigest())
        for key, data in [('pose', pose), ('target', target)]:
            data.astype('<f8').tofile(output / f'{key}{n}.f64')
    (output / 'native.json').write_text(json.dumps(rows, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('binary', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--from-traces', action='store_true', help='Use existing native*.npz runs')
    args = parser.parse_args()
    work = args.output.resolve()
    work.mkdir(parents=True, exist_ok=True)
    if not args.from_traces:
        run(args.source, args.binary, work)
    summarize(work)
