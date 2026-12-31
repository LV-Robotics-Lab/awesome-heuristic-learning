"""Check the pinned 979-byte classifier on official MNIST test images."""

import argparse
import csv
import gzip
import hashlib
import io
import json
import runpy
import struct
from pathlib import Path
from urllib.request import urlopen

import numpy as np

HERE = Path(__file__).resolve().parent
OBSERVER = HERE.parents[1] / "docs/lab/hog979/observer.py"
PIN = "e09413711f227d591508bc6e7f9ba263451959e7"
REPO = "https://raw.githubusercontent.com/CoreSheep/MNIST-Under-1KB-Without-Neural-Nets/"
DATA = "https://storage.googleapis.com/cvdf-datasets/mnist/"
IMAGES, LABELS = "t10k-images-idx3-ubyte.gz", "t10k-labels-idx1-ubyte.gz"
DIGEST = {
    IMAGES: "8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6",
    LABELS: "f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6",
    "results/predictions980.csv": "33b5e431d6eb8d9fc7f54d965f866b1b65ac3cf9f19b4a39240f46a4d5d81e7d",
    "models/mnist980_hog.py": "e0af3ac5771b98185bedc0fee6ad09cd9164db913cdfefb34757d9d934d90312",
}


def raw(name, local):
    if local:
        value = local.read_bytes()
    else:
        prefix = DATA if name in (IMAGES, LABELS) else REPO + PIN + "/"
        with urlopen(prefix + name, timeout=35) as response:
            value = response.read()
    if hashlib.sha256(value).hexdigest() != DIGEST[name]:
        raise ValueError(f"SHA-256 mismatch for {name}")
    return value


def idx(path, name, shape):
    data = gzip.decompress(raw(name, path / name if path else None))
    head = struct.pack(">I" + "I" * len(shape), 2048 + len(shape), *shape)
    if not data.startswith(head):
        raise ValueError(name)
    return np.frombuffer(data, dtype=np.uint8, offset=len(head)).reshape(shape)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="scratch directory outside the site")
    parser.add_argument("--model", type=Path)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--data", type=Path)
    args = parser.parse_args()
    out = args.output
    out.mkdir(parents=True, exist_ok=True)
    release = raw("models/mnist980_hog.py", args.model)
    images = idx(args.data, IMAGES, (10000, 28, 28))
    model = runpy.run_path(str(OBSERVER))["Classifier"](release)
    check = runpy.run_path(str(HERE / "pairs.py"))["Pairs"](model)
    # No test labels or recorded predictions have been read yet.
    results = check.block(images)
    results.tofile(out / "native.f64")
    labels = idx(args.data, LABELS, (10000,))
    archive = raw("results/predictions980.csv", args.archive)
    table = list(csv.DictReader(io.StringIO(archive.decode("ascii"))))
    if (len(table) != len(labels) or
            any(int(row["index"]) != i or int(row["label"]) != labels[i]
                for i, row in enumerate(table))):
        raise ValueError("published indices or labels differ")
    published = np.array([int(r["mnist980_hog"]) for r in table])
    pred = results[:, 0].astype(np.uint8)
    labels.tofile(out / "labels.u8")
    bad = np.flatnonzero(pred != labels)
    stats = {**check.summary(), "pin": PIN, "digests": DIGEST,
             "author_correct": int((published == labels).sum()),
             "native_correct": int((pred == labels).sum()),
             "prediction_sha256": hashlib.sha256(pred.tobytes()).hexdigest(),
             "author_differences": np.flatnonzero(pred != published).tolist(),
             "errors_by_label": np.bincount(labels[bad], minlength=10).tolist()}
    (out / "native.json").write_text(json.dumps(stats, indent=2) + "\n")
    print(json.dumps(stats))
    print("First 20 errors by index", bad[:20])
    print("Smallest margins", np.argsort(np.diff(np.sort(results[:, -10:]), axis=1)[:, -1])[:10])


if __name__ == "__main__":
    main()
