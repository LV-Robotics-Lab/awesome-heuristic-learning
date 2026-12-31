"""Compare the exact post, actual expression stops and local fallback on the Letters test set."""
import argparse
from hashlib import sha256
import gzip
import json
from pathlib import Path
import sys
import warnings

import numpy as np

HOME = Path(__file__).resolve().parents[2] / "docs/lab/emnist"
SOURCE = "f824d2b045a6ee755ea01eaf30ed6d616184b90b9610d5b25b676303988eccaf"
IMAGES = "50f0e93d75b99b463e9760b8345866f22587fa2c2fba472730a5ba09c693412d"
LABELS = "924955c31fe7fd809b7303b5c0141282955f4b8390c74cdfd5d80435e0f4b4cb"


def checked(path, expected):
    data = path.read_bytes()
    if sha256(data).hexdigest() != expected:
        raise ValueError("Digest mismatch for " + str(path))
    return data


def dataset(root):
    images = checked(root / "emnist-letters-test-images-idx3-ubyte.gz", IMAGES)
    labels = checked(root / "emnist-letters-test-labels-idx1-ubyte.gz", LABELS)
    return (np.frombuffer(gzip.decompress(images), np.uint8, offset=16).reshape(20800, 28, 28),
            np.frombuffer(gzip.decompress(labels), np.uint8, offset=8) - 1)


def load(text):
    scope = {}
    exec(compile((HOME / "trace.py").read_bytes(), "trace.py", "exec"), scope)
    return scope["install"](text, (HOME / "expanded.py").read_text(), (HOME / "codes.json").read_text())


def compare(source, images, labels):
    code = compile(source, "posted.py", "exec")
    original, local = load(source.decode("cp850")), load("")
    env = {}
    actual = bytearray()
    winners = bytearray()
    counts = {}
    error, rows, total = 0.0, 0, 0
    for image in images:
        x = image.astype(np.float64)
        env["X"] = x
        exec(code, env)
        answer = env["p"]
        actual.append(int(answer))
        left = list(original.run(x))
        right = list(local.run(x))
        if answer != left[-1][1] or answer != right[-1][1] or len(left) != 24:
            raise AssertionError("Class or step mismatch at image " + str(len(actual) - 1))
        assert [r[0] for r in left] == [r[0] for r in right]
        a = {pos: value for pos, value, *_ in left}
        b = {pos: value for pos, value, *_ in right}
        for pos in (6, 10, 13, 14, 15, 16, 17, 18, 19, 20):
            assert np.array_equal(a[pos], b[pos])
        # Independent multiply/add. Some Accelerate builds raise floating
        # point flags during GEMV even when every returned score is finite.
        direct = np.sum(a[13].astype("f8") * a[18].ravel(), axis=1)
        scores = a[19]
        if not np.isfinite(scores).all() or np.argmax(direct) != a[20]:
            raise ArithmeticError("Bad score at " + str(len(actual) - 1))
        error = max(error, float(np.max(abs(scores - direct)) / np.max(abs(direct))))
        rows += len(scores)
        total += len(left)
        winners.append(int(a[20]))
        counts[str(a[20])] = counts.get(str(a[20]), 0) + 1
    pred = np.frombuffer(actual, np.uint8)
    return dict(images=len(images), correct=int(np.count_nonzero(pred == labels)),
                prediction_sha256=sha256(actual).hexdigest(), winners_sha256=sha256(winners).hexdigest(),
                stopsPerTrace=24, stopsEachImplementation=total, finiteScores=rows,
                maxScoreDifferenceDividedByMaxMagnitude=error,
                winningRows=len(counts), exactAgreements=len(images))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("folder", type=Path, help="Folder with posted.py and the two published test IDX gzip files")
    p.add_argument("--output", required=True, type=Path)
    args = p.parse_args()
    source = checked(args.folder / "posted.py", SOURCE)
    images, labels = dataset(args.folder)
    results = dict(python=sys.version.split()[0], numpy=np.__version__, bytes=len(source), sha256=SOURCE)
    with warnings.catch_warnings(record=True) as alerts:
        warnings.simplefilter("once", RuntimeWarning)
        for name, x in (("upright", images.transpose(0, 2, 1)), ("stored", images)):
            results[name] = compare(source, x, labels)
            print(name, results[name], flush=True)
    results["warnings"] = sorted(set(str(w.message) for w in alerts))
    args.output.write_text(json.dumps(results, indent=2) + "\n")


if __name__ == "__main__":
    main()
