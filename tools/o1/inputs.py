"""Read one local binary stream from browser.mjs, with no credentials, file writes or network."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import sys

for name in ["VECLIB_MAXIMUM_THREADS","OMP_NUM_THREADS","MKL_NUM_THREADS","OPENBLAS_NUM_THREADS","BLIS_NUM_THREADS"]:
    os.environ[name]="1"
import numpy as np

root=Path(__file__).resolve().parents[2]
pins=json.loads((root/"docs/lab/o1/pins.js").read_text().split("export const pins = ")[1].rstrip(";\n"))
src=Path(sys.argv[1]).resolve()
for key in ["hl/control.py","hl/feedback.npz"]:
    if hashlib.sha256((src/key).read_bytes()).hexdigest()!=pins["files"][key][1]:
        raise ValueError("Unverified "+key)
spec=importlib.util.spec_from_file_location("o1_control",src/"hl/control.py")
obj=importlib.util.module_from_spec(spec)
spec.loader.exec_module(obj)
policy=obj.Controller()
raw=sys.stdin.buffer.read()
if len(raw)%((2336+29)*4):
    raise ValueError("Unexpected sample size")
frames=np.frombuffer(raw,"<f4").reshape(-1,2336+29)
ref=np.stack([policy.act(frame[:2336][None])[0] for frame in frames])
actual=frames[:,2336:]
delta=np.abs(actual.astype("d")-ref)
if not np.isfinite(delta).all():
    raise ValueError("Non-finite difference")
i,j=map(int,np.unravel_index(delta.argmax(),delta.shape))
fail=int(np.count_nonzero(delta>8e-5+1e-5*np.abs(ref.astype("d"))))
print(json.dumps({"inputs":len(frames),"abs_max":float(delta[i,j]),"exceeded":fail,
                  "worst":[i+1,j,float(ref[i,j]),float(actual[i,j])]}))
