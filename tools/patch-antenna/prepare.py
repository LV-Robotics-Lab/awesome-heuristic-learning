"""Verify pinned inputs locally. No upstream sources or test data are distributed."""
import argparse
import base64
import hashlib
import json
import lzma
from pathlib import Path
import urllib.request
import ast

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / "docs/lab/patch-antenna"


def manifest():
    meta = json.loads((LAB / "manifest.js").read_text().split("export const meta=", 1)[1].strip().rstrip(";"))
    meta["files"]["results/antenna/scores.csv"] = json.loads((HERE / "score-ref.json").read_text())
    return meta


def input_root(folder, download=False):
    meta = manifest()
    folder = Path(folder).resolve()
    if folder.is_relative_to(LAB.parents[2]):
        raise ValueError("Use a private input directory outside the checkout")
    prefix = f"https://raw.githubusercontent.com/{meta['repo']}/{meta['rev']}/"
    for path, (count, digest) in meta["files"].items():
        file = folder / path
        if file.exists():
            if file.stat().st_size != count:
                raise ValueError(path)
            payload = file.read_bytes()
        elif download:
            with urllib.request.urlopen(prefix + path, timeout=40) as r:
                payload = r.read(count + 1)
        else:
            raise FileNotFoundError(file)
        if len(payload) != count or hashlib.sha256(payload).hexdigest() != digest:
            raise ValueError("Unexpected bytes in " + path)
        if not file.exists():
            file.parent.mkdir(parents=True, exist_ok=True)
            with file.open("xb") as f:
                f.write(payload)
    return folder


def weights(base):
    # Decode only the verified literal, without executing the source.
    import numpy as np
    import csv
    tree = ast.parse((base / "src/antenna/stage1.py").read_text())
    blob, = (n.value for n in ast.walk(tree) if isinstance(n, ast.Constant) and isinstance(n.value, bytes))
    packed = lzma.decompress(base64.b85decode(blob))
    assert len(packed) == 993 * 8
    values = np.frombuffer(packed, np.uint8).reshape(8, -1).T.copy().tobytes()
    with (base / "results/antenna/stage1.csv").open(encoding="utf-8-sig", newline="") as f:
        data = list(csv.reader(f))[1:]
    assert np.array([float(row[3]) for row in data[:993]], dtype="<f8").tobytes() == values
    return hashlib.sha256(values).hexdigest()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("folder", type=Path)
    ap.add_argument("--download", action="store_true", help="Fetch missing objects by pinned commit")
    cmd = ap.parse_args()
    print(weights(input_root(cmd.folder, cmd.download)))
