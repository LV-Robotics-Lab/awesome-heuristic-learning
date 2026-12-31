"""Extend the gallery's 128 public draws with the 256 additional paired drops."""
from hashlib import sha256
from pathlib import Path
from runpy import run_path
import numpy as np

here = Path(__file__).resolve()
release = run_path(str(here.parents[1] / "prepare.py"))["release"]
extra = []
for seed in range(179201, 179457):
    row = release(seed)
    extra.append(row["q"] + row["offset"] + row["rotation"])
blob = np.asarray(extra, dtype="<f8").tobytes()
assert len(blob) == 256 * 19 * 8
dest = here.parents[3] / "docs/lab/pen/rehearsal/draws.bin"
dest.write_bytes(blob)
print(sha256(blob).hexdigest(), dest)
