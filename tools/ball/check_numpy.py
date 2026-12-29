"""Compare every browser target with Xu's NumPy expression at the same MJCF time."""
from pathlib import Path
import subprocess
import tempfile
from types import SimpleNamespace

import numpy as np
from numpy import c_, cos, sin

with tempfile.TemporaryDirectory() as directory:
    data = Path(directory) / 'revo3.f64'
    subprocess.run(['node', Path(__file__).with_name('check.mjs'), data], check=True)
    rows = np.fromfile(data, dtype=np.float64).reshape(10000, 22)

np.testing.assert_allclose(rows[:, 0], np.arange(10000) * .002, rtol=0, atol=1e-10)
d = SimpleNamespace()
reference = np.empty((10000, 21))
for i, timestamp in enumerate(rows[:, 0]):
    d.time = float(timestamp)
    # Original expression from minimal.py. MIT, Lixin Xu. See docs/lab/ball/LICENSE.txt.
    d.ctrl=.5+[3,sin(t:=8*d.time),cos(t)]@([*b"8go.7,;GG[LI)|W^U{+ip"]**c_[15:18])*3e-20
    reference[i] = d.ctrl

np.testing.assert_allclose(rows[:, 1:], reference, rtol=0, atol=1e-14)
print(f'Checked {reference.size:,} controls with NumPy {np.__version__}.')
print(f'Maximum absolute error {np.max(np.abs(rows[:, 1:] - reference)):.3g}')
