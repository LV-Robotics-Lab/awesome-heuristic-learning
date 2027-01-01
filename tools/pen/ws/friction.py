"""One numerical control. Use the gallery exponential in native MuJoCo.

Only eval.py's call to np.exp is substituted. Each call still receives that
run's own d.qvel-based vector. There are no input trajectories or fitted
constants. Keep this diagnostic separate from the unmodified native run.
"""
from argparse import ArgumentParser
from ctypes import CDLL, c_void_p
from hashlib import sha256
import os
from pathlib import Path
import runpy
import subprocess
import sys

import numpy as np


def build(source, temp):
    c = source / "friction.c"
    generator = source / "build.py"
    assert sha256(c.read_bytes()).hexdigest() == (
        "e781a9a57bce32054ac91fde9acf825d1e0b5f4f8049af36c4105c5841de23ae")
    assert sha256(generator.read_bytes()).hexdigest() == (
        "58bddc62e326aa6b6159c429ae4c407160bea264244e4f5ec58d8967e638baec")
    text = runpy.run_path(str(generator))["constants"]()
    (temp / "powers.h").write_text(text)
    row = temp / "row.c"
    row.write_text(c.read_text() + """
void row22(const double *input, double *out) {
    for (int j=0; j<22; ++j) out[j] = decay(input[j]);
}
""")
    path = temp / ("decay.dylib" if sys.platform == "darwin" else "decay.so")
    flags = ["-dynamiclib"] if sys.platform == "darwin" else ["-fPIC", "-shared"]
    subprocess.run([os.environ.get("CC", "cc"), *flags, "-O3", "-ffp-contract=off",
                    "-Wno-unknown-attributes", "-Wno-attributes", str(row), "-lm",
                    "-o", str(path)], check=True)
    return path


class CommonDecay:
    def __init__(self, path):
        self.handle = CDLL(str(path))
        self.evaluate = self.handle.row22
        self.evaluate.argtypes = (c_void_p, c_void_p)
        self.evaluate.restype = None
        self.calls = 0

    def __getattr__(self, name):
        return getattr(np, name)

    def exp(self, a):
        assert a.dtype == np.float64 and a.flags.c_contiguous and a.shape == (22,)
        out = np.empty_like(a)
        self.evaluate(a.ctypes.data, out.ctypes.data)
        self.calls += 1
        return out


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path)
    p.add_argument("library", type=Path, nargs="?", default=Path(__file__).resolve().parents[2] / "mj315")
    args = p.parse_args()
    print(build(args.library, args.output))
