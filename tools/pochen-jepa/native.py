"""Compile the original, unmodified Rust cdylib and run the upstream Python loop."""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

from source import RUST, environment, inputs, read_rows, selection


class Witness:
    """Optional interchange files for comparing Rust targets on identical sensor bytes."""
    def __init__(self, camera_poses=True):
        self.camera_poses=camera_poses
        self.actions, self.frames, self.images, self.views = [], [], [], []
        self.state = None

    def __call__(self, m, d):
        self.actions.append(d.ctrl.copy())
        self.state = d

    def on_frame(self, camera, frame):
        self.frames.append((len(self.actions), camera))
        self.images.append(frame)
        if not self.camera_poses:
            return
        # Camera calibration only. Preserve the exact renderer inputs at this
        # exposure. Never write these arrays to docs or the verification CSV.
        assert self.state is not None
        self.views.append([getattr(self.state, k).copy().ravel() for k in
                           ('geom_xpos','geom_xmat','cam_xpos','cam_xmat')])

    def dump(self, path):
        import numpy as np
        path.mkdir(exist_ok=True, parents=True)
        np.asarray(self.actions, dtype='<f8').tofile(path/'targets.bin')
        np.asarray(self.images, dtype='u1').tofile(path/'rgb.bin')
        np.asarray([np.concatenate(v) for v in self.views],dtype='<f8').tofile(path/'views.bin')
        (path/'cameras.json').write_text(json.dumps(self.frames))


def main():
    ap = ArgumentParser(description=__doc__)
    ap.add_argument('checkout', type=Path)
    ap.add_argument('output', type=Path)
    ap.add_argument('groups', nargs='*', default=['all'])
    ap.add_argument('--witness', type=Path, help='Save all frames and commands. Use only for small subsets.')
    ap.add_argument('--library', type=Path, help='Use an existing native build from this commit.')
    opts = ap.parse_args()
    trials = inputs(opts.checkout)
    scene, bridge = environment(opts.checkout)
    done = read_rows(opts.output) if opts.output.exists() else {}
    keys = selection(trials, opts.groups)
    if not keys:
        ap.error('Choose a split, all, or split-index cases')
    with tempfile.TemporaryDirectory() as tmp:
        lib = opts.library
        if not lib:
            lib = Path(tmp)/('jepa.dylib' if sys.platform == 'darwin' else 'libjepa_policy.so')
            subprocess.run([os.environ.get('RUSTC', 'rustc'), *RUST, 'src/lib.rs', '-o', lib],
                           cwd=opts.checkout, check=True)
        policy = bridge.make_policy(lib)
        count, diffs = 0, 0
        start = time.monotonic()
        with opts.output.open('a', buffering=1) as out:
            for key in keys:
                if key in done:
                    continue
                row, author = trials[key]
                watch = Witness() if opts.witness else None
                result = scene.run(row, policy, watch)
                if watch:
                    watch.dump(opts.witness/key)
                item = dict(case=key, task=row['task'], seed=str(row['seed']), **result)
                print(json.dumps(item, separators=(',', ':'), allow_nan=False), file=out)
                count += 1
                mismatch = author['success'] != result['success']
                diffs += int(mismatch)
                if mismatch or count % 50 == 0 or count <= 3:
                    print(count, key, int(result['success']), diffs, round(time.monotonic()-start, 2), flush=True)
        print('completed', count, 'verdict differences in this invocation', diffs, flush=True)


if __name__ == '__main__':
    main()
