"""Record native Python inputs, outputs and states outside the web root."""
import argparse
from pathlib import Path
import sys
import json

import numpy as np
import mujoco

from build import PINS, checksum


def run(src, folder, motion):
    assert mujoco.__version__ == "3.5.0" and np.__version__ == "2.2.6"
    for filename, sha in PINS.items():
        assert checksum((src/filename).read_bytes()) == sha
    sys.path.insert(0, str(src))
    import demo

    class Probe(demo.Controller):
        def __init__(self):
            super().__init__()
            self.inputs, self.targets = [], []

        def __call__(self, x):
            self.inputs.append(x.copy())
            y = super().__call__(x)
            self.targets.append(y.copy())
            return y

    policy = Probe()
    ref = demo.read_motion(motion) if motion else demo.synthetic(policy.neutral)
    actual, reason = demo.simulate(ref, policy)
    silent, check = demo.simulate(ref, demo.Controller())
    assert np.array_equal(silent, actual) and check == reason
    inputs = np.stack(policy.inputs)
    targets = np.stack(policy.targets)
    n = len(actual)-1
    err = actual[1:] - ref[1:n+1]
    result = dict(python=sys.version.split()[0], numpy=np.__version__, mujoco=mujoco.__version__,
                  steps=n, frames=len(ref), stop=int(reason), joint_rms=np.sqrt(np.mean(err[:, 7:]**2)),
                  max_height_error=np.abs(err[:, 2]).max())
    folder.mkdir(parents=True, exist_ok=True)
    for name, data in (("input", inputs), ("targets", targets), ("ref", ref), ("actual", actual)):
        raw = data.astype("<f8").tobytes()
        (folder/(name+".bin")).write_bytes(raw)
        result[name+"_sha256"] = checksum(raw)
    print(json.dumps(result, indent=2))
    (folder/"native.json").write_text(json.dumps(result, indent=2)+"\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("tracker", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--motion", type=Path)
    args = p.parse_args()
    run(args.tracker.resolve(), args.output, args.motion)
