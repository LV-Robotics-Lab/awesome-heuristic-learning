"""Run the two pinned original classifiers and compare published practice predictions."""
import base64
import hashlib
import os
import json
import platform
import tempfile
from urllib.request import urlopen
import sys
from pathlib import Path
import numpy as np

here = Path(__file__).resolve().parent
lab = here.parents[1] / "docs" / "lab" / "photo-gate"
sha = "cf47a2281a2ebc461b1af6183706e18b46a1f937"
repo = "shohuku/heuristic-learning-as-code"
if not os.environ.get("GATE_DATA"):
    tmp = tempfile.TemporaryDirectory()
    os.environ["GATE_DATA"] = tmp.name
    for animal in ("cats", "dogs"):
        name = f"practice_{animal}.npy"
        path = "examples/photos/sample/" + name
        try:
            with urlopen(f"https://raw.githubusercontent.com/{repo}/{sha}/{path}", timeout=15) as response:
                data = response.read()
        except OSError:
            with urlopen(f"https://cdn.jsdelivr.net/gh/{repo}@{sha}/{path}", timeout=15) as response:
                data = response.read()
        (Path(tmp.name) / name).write_bytes(data)
for name, digest in json.loads((lab / "hashes.json").read_text()).items():
    path = lab / "original" / name
    if name.endswith(".npy"):
        path = Path(os.environ["GATE_DATA"]) / path.name
    assert hashlib.sha256(path.read_bytes()).hexdigest() == digest
sys.path.insert(0, str(lab))
from observe import DAYS, policies, predict, trace

practice = (here / "practice.json").read_bytes()
assert hashlib.sha256(practice).hexdigest() == "48cfa68646418e62757ef196736fdc8750b8a97b45c8604f1c54060dc2a59f9a"
answers = json.loads(practice)
results = dict(python=platform.python_version(), numpy=np.__version__, sample="240 practice photos", days={})
for day in DAYS:
    masks = []
    for version in policies:
        bits = np.unpackbits(np.frombuffer(base64.b64decode(answers[version][day]), np.uint8))
        masks.append(bits.reshape(2, 600)[:, :120].reshape(-1))
    expected = np.stack(masks, axis=1)
    observed = [predict(i, day) for i in range(240)]
    actual = (np.array([r[1:] for r in observed]) == np.array([[1]] * 120 + [[0]] * 120)).astype(int)
    mismatches = np.argwhere(actual != expected)
    print(day, actual.sum(axis=0), len(mismatches), mismatches[:8], flush=True)
    assert not len(mismatches)
    probes = {}
    for i in (0, 2, 5, 124, 143, 239):
        steps = json.loads(trace(i, day))
        layers = [e for e in steps if e["kind"] == "answer"]
        assert [e["cat"] for e in layers] == observed[i][1:]
        probes[i] = dict(scores=[e["score"] for e in layers],
                         votes=[[c["score"] for c in e["cells"]] for e in layers],
                         paths=[[e["file"], e["line"], e["stack"]] for e in steps])
    results["days"][day] = dict(records=observed, probes=probes)
(here / "native.json").write_text(json.dumps(results,separators=(",", ":"))+"\n")
