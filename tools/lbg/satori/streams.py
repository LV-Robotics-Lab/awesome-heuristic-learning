"""Generate the PCG64 initial states for the independent landing study."""
from pathlib import Path
import hashlib
import numpy as np

data = bytearray()
for seed in range(72000, 73024):
    rng = np.random.default_rng(seed)
    assert rng.bit_generator.__class__.__name__ == "PCG64"
    pair = rng.bit_generator.state["state"]
    for key in ("state", "inc"):
        data += int(pair[key]).to_bytes(16, byteorder="little")
out = Path(__file__).resolve().parents[3] / "docs/lab/classic/box/starts.bin"
assert len(data) == 32768
out.write_bytes(data)
print(hashlib.sha256(data).hexdigest())
