"""Generate local motion import tests from the public six-second reference."""
from pathlib import Path
import sys
import numpy as np

p = Path(sys.argv[2])
p.mkdir(exist_ok=True, parents=True)
q = np.fromfile(sys.argv[1], dtype="<f8").reshape(-1, 36)
np.savez(p/"clip.npz", fps=50, qpos=q[:111])
np.savez_compressed(p/"other.npz", fps=np.int32(50), qpos=np.asfortranarray(q.astype(">f4")[:121]))
np.savez(p/"bad.npz", fps=48, qpos=q[:119])
np.savez(p/"huge.npz", fps=50, qpos=np.tile(q, (2, 1)))
v = q[:31].copy()
v[16:, 2] += .44
np.savez_compressed(p/"drop.npz", qpos=v)
