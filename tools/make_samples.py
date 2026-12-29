"""Run python make_samples.py [data-directory] to write samples.json there.

Requires NumPy and local MNIST t10k IDX gzip files, cranmer154.py and
solstice147.py. The two submissions are read only as byte strings.
Scoring follows https://github.com/paperpaper886/mnist-byte-golf-bench
"""
import gzip
import hashlib
import json
import re
import sys
from pathlib import Path

import numpy as np

DIGEST = {
    "cranmer154.py": "fc5c9c26a0b8a3070219a59473ef96804cbcdb145dfe48d835455f2bad2e5b39",
    "solstice147.py": "22345f8d748d5aeabf18893c5cd561295b8d480273e78e7b5d595b988540937a",
    "t10k-images-idx3-ubyte.gz": "8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6",
    "t10k-labels-idx1-ubyte.gz": "f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6",
}


def checked(path):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST[path.name]:
        raise ValueError(f"Unexpected file contents: {path.name}")
    return data


def weights(path):
    key = re.search(rb'b"([^"]+)"', checked(path)).group(1)
    values = np.frombuffer(key, dtype=np.uint8).astype(np.int64)
    # Each class uses a distinct exponent. Signed 64-bit wraparound is intentional.
    return np.power(values, np.arange(11, 21, dtype=np.int64)[:, None])


def features(batch):
    # Treat each uint8 image as one sample. The second gradient spans
    # the two first derivatives as well as the row and column dimensions.
    d1 = np.stack(np.gradient(batch, axis=(1, 2)), axis=1)
    d2 = np.stack(np.gradient(d1, axis=(1, 2, 3)), axis=1)
    mixed = np.fft.irfftn(batch[:, None, None] * d2, axes=(1, 2, 3, 4))
    # The 147-byte program uses the first 54 of the same 57 features.
    patch = mixed.transpose(0, 4, 3, 2, 1)[:, :4, :3]
    return patch.reshape(len(batch), -1)[:, :57]


def choose(labels, a, b):
    both = (a == labels) & (b == labels)
    indices = [int(np.flatnonzero(both & (labels == n))[0]) for n in range(10)]
    # Pick the first disagreements for five distinct true digits.
    errors = set()
    for mask in [a == labels, a == labels, b == labels, b == labels,
                 (a != labels) & (b != labels)]:
        i = next(i for i in np.flatnonzero(mask & (a != b)) if labels[i] not in errors)
        indices.append(int(i))
        errors.add(labels[i])
    return indices


def main(root):
    raw = gzip.decompress(checked(root / "t10k-images-idx3-ubyte.gz"))
    images = np.frombuffer(raw, dtype=np.uint8, offset=16).reshape(10000, 28, 28)
    raw = gzip.decompress(checked(root / "t10k-labels-idx1-ubyte.gz"))
    labels = np.frombuffer(raw, dtype=np.uint8, offset=8)
    table = np.concatenate([features(images[i:i+64]) for i in range(0, len(images), 64)])
    predictions = []
    for file, expected in [("cranmer154.py", 9511), ("solstice147.py", 9526)]:
        w = weights(root / file)
        pred = np.argmin(table[:, :w.shape[1]] @ w.T, axis=1)
        n = np.count_nonzero(pred == labels)
        print(f"{file} {n}/{len(labels)}")
        if n != expected:
            raise ValueError(f"Expected {expected} correct classifications")
        predictions.append(pred)
    a, b = predictions
    print(f"Different predictions on {np.count_nonzero(a != b)} images")
    samples = [dict(index=i, label=int(labels[i]), p154=int(a[i]), p147=int(b[i]),
                    pixels=images[i].ravel().tolist()) for i in choose(labels, a, b)]
    (root / "samples.json").write_text(json.dumps(samples, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else Path("."))
