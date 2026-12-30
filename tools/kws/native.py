"""Check the debugger against pristine kws.py and stream native evidence to verify.mjs."""
import base64
import hashlib
import json
import os
from pathlib import Path
import sys

for variable in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS",
                 "VECLIB_MAXIMUM_THREADS", "BLIS_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[variable] = "1"

import numpy as np
from pin import bundle, expected

for name, sha in expected.items():
    assert hashlib.sha256((bundle/name).read_bytes()).hexdigest() == sha
sys.path.insert(0, str(bundle))
import kws
import bridge


def binary(a, dtype="<f4"):
    return base64.b64encode(np.asarray(a, dtype=dtype).tobytes()).decode()


def fixtures():
    folder = Path(os.getenv("AHL_DOCS", bundle.parents[1]))/"lab"/"commands"
    manifest = (folder / "inputs.js").read_text().partition("=")[2].strip().rstrip(";")
    entries = json.loads(manifest)
    assert entries["labels"] == kws.LABELS
    for n, row in enumerate(entries["examples"]):
        label = n % 12
        file = kws.LABELS[label]+("-miss" if n >= 12 else "")+".wav"
        path = folder/file
        assert hashlib.sha256(path.read_bytes()).hexdigest() == row["sha"]
        yield file, label, kws.read_wav(str(path))
    yield "zeros", None, np.zeros(kws.RATE, "i2")
    yield "constant", None, np.full(kws.RATE, 8192, "i2")
    word = kws.read_wav(str(folder/"stop.wav"))
    yield "short", None, word[1600:12601]
    yield "long", None, np.pad(word, (5073, 10913))


def reference(model, case):
    name, target, pcm = case
    fitted = kws.fit_length(pcm)
    final, heard, aligned, flat = model.explain(fitted)
    assert np.array_equal(model.scores(fitted), final)
    desc = model.features.describe(aligned[None])[0]
    z = ((desc[None]@model.m["project"]-model.m["mean"])/model.m["scale"])[0]
    phi = np.concatenate([[1], z, z[model.pair[0]]*z[model.pair[1]]/len(z)**.5]).astype("f4")
    raw = phi@model.m["weights"]
    swing = model.features.swing(fitted.astype("f4")[None])
    order = np.argsort(-final)
    arrays = {"trim" if len(pcm) > kws.RATE else "pad": fitted, "heard": heard,
              "aligned": aligned, "desc": desc, "z": z, "basis": phi, "scores": raw,
              "swing": swing, "flat": flat, "bonus": final, "pick": order}
    bridge.begin(pcm.tobytes())
    stream = [(json.loads(meta), np.frombuffer(data, dtype="<f4")) for meta, data in bridge.run]
    assert len(stream) == 28
    for key, a in arrays.items():
        measured, = (vec for meta, vec in stream if meta["kind"] == key)
        assert np.array_equal(measured, np.asarray(a, "f4").ravel()), (name, key)
    return {
        "name": name, "target": target, "samples": len(pcm), "prediction": int(order[0]),
        "order": [int(i) for i in order], "winner_score": float(final[order[0]]),
        "label": kws.LABELS[int(order[0])], "flat": flat, "start": stream[0][0]["fields"][0],
        "arrays": {k: binary(v) for k, v in arrays.items()},
        "pcm": binary(pcm, "<i2") if target is None else None,
        "sequence": [[meta["kind"], meta["source"], meta["owner"]] for meta, _ in stream],
    }


if __name__ == "__main__":
    version = json.loads(bridge.setup(bundle/"kws.py"))
    model = kws.KeywordSpotter()
    rows = [reference(model, case) for case in fixtures()]
    if "--wire" in sys.argv:
        checks = {k: {str(i): binary(m[i]) for i in (0, 341, len(m)-1)}
                  for k, m in model.m.items() if k in ("project", "weights")}
        print(json.dumps({"info": version, "cases": rows, "weights": checks}, allow_nan=False))
    else:
        print(f'CPython {version["python"]} / NumPy {version["numpy"]}')
        for r in rows:
            print(f'{r["name"]:24s} {r["samples"]:6} {r["label"]:12s} flat={r["flat"]}')
        clips = [r for r in rows if r["target"] is not None]
        print(sum(r["target"] == r["prediction"] for r in clips), "/", len(clips))
