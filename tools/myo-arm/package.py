"""Write/check the browser manifest without bundling the myo-sim wheel."""
import argparse
import hashlib
import json
from pathlib import Path

here = Path(__file__).resolve().parent
lab = here.parents[1]/"docs"/"lab"/"myo-arm"
args = argparse.ArgumentParser(description=__doc__)
args.add_argument("--settings",type=Path)
args.add_argument("--check",action="store_true")
args = args.parse_args()
spec = json.loads((here/"source.json").read_text())
files = {}
if args.settings:
    if args.check:
        assert (lab/"settings.json").read_bytes() == args.settings.read_bytes()
    else:
        (lab/"settings.json").write_bytes(args.settings.read_bytes())
for path, sha in spec["files"].items():
    if not (path.startswith("myo_reach_hl/tracking/") or path.endswith("/arm_fixed.py")):
        continue
    f = Path(path).name
    if f.endswith(".py"):
        f += ".txt"
    data = (lab/f).read_bytes()
    assert hashlib.sha256(data).hexdigest() == sha, f
    files[f] = {"bytes":len(data),"sha":sha}
for f in ["model.py","bridge.py","settings.json"]:
    data = (lab/f).read_bytes()
    files[f] = {"bytes":len(data),"sha":hashlib.sha256(data).hexdigest()}
spec["files"] = files
result = "// Generated with tools/myo-arm/package.py\nexport default "+json.dumps(spec,indent=2)+";\n"
if args.check:
    assert (lab/"assets.js").read_text()==result
else:
    (lab/"assets.js").write_text(result)
