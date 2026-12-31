"""Compare native CPU model and the wheel-derived gallery recipe in MuJoCo 3.11."""
from pathlib import Path
import argparse
import json
import sys
import tempfile
sys.path.insert(0,str(Path(__file__).resolve().parent))
from native import PIN, LAB, verify, digest
import urllib.request

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--source", type=Path, required=True)
parser.add_argument("--wheel", type=Path, help="optional local official wheel")
args = parser.parse_args()
verify(args.source, False)
wheel = PIN["model"]
if args.wheel:
    raw = args.wheel.read_bytes()
else:
    with urllib.request.urlopen(wheel["url"],timeout=50) as r:
        raw = r.read(wheel["bytes"]+1)
if len(raw) != wheel["bytes"] or digest(raw) != wheel["sha"]:
    raise ValueError("Different MuscleMimic package")
import numpy as np
import mujoco as mj
sys.path.insert(0,str(args.source.resolve()))
sys.path.insert(0,str(LAB))
from model import build
from myo_reach_hl import make_env

cfg = json.loads((LAB/"settings.json").read_text())
with tempfile.TemporaryDirectory() as root:
    for name, data in build(raw,cfg):
        dest = Path(root)/name
        dest.parent.mkdir(exist_ok=True,parents=True)
        dest.write_bytes(data)
    w = mj.MjModel.from_xml_path(str(Path(root)/"body"/"myofullbody.xml"))
env = make_env("body-random")
try:
    m = env.model
    checked = 0
    for k in dir(m):
        a, b = getattr(m,k), getattr(w,k)
        if not isinstance(a,np.ndarray):
            continue
        if k in ("_sizes","geom_matid","names_map") or k.startswith(("tex_","mat_","name_")):
            continue
        assert np.array_equal(a,b), k
        checked += 1
    for k in dir(m.opt):
        a,b = getattr(m.opt,k), getattr(w.opt,k)
        if k.startswith("_") or callable(a):
            continue
        assert np.array_equal(a,b), k
    for kind in ("joint","actuator","tendon","geom","body","site","mesh"):
        for i in range(getattr(m,"n"+("jnt" if kind=="joint" else "u" if kind=="actuator" else kind))):
            assert getattr(m,kind)(i).name == getattr(w,kind)(i).name
    print("Matched arrays",checked,"all option fields and ordered physics names")
finally:
    env.close()
