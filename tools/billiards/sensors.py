"""Capture the original, single-frame sensor for every published layout."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import struct
import sys
import tempfile
import zlib

for key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS",
            "VECLIB_MAXIMUM_THREADS", "BLIS_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[key] = "1"

import cv2
import mujoco as mj
import numpy as np

OUT = Path(__file__).resolve().parents[2] / "docs/lab/billiards"
GROUPS = ("center", "full", "dense")
SEEDS = range(918240600, 918240800)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def pack_delta(image, reference):
    # A reversible byte encoding. Store all differing RGB triples, even when
    # the difference is one bit of antialiasing. No contours or object IDs.
    xor = np.bitwise_xor(image, reference).reshape(-1, 3)
    idx = np.flatnonzero(np.bitwise_or.reduce(xor, axis=1)).astype("<u4")
    jumps = np.diff(idx, prepend=np.uint32(0)).astype("<u4")
    return struct.pack("<I", len(idx)) + jumps.tobytes() + xor[idx].tobytes()


def capture(root, dest=OUT):
    sys.path[:0] = [str(root / "env"), str(root)]
    import run
    import robot
    cv2.setNumThreads(1)
    assert mj.__version__ == "4.2.0"
    dest.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as scratch:
        cache = Path(scratch)
        for count, groups in [(0, (None,)), (4, GROUPS[:2]), (7, GROUPS[2:])]:
            model = robot.model(count)
            with mj.Renderer(model, 500, 1000) as camera:
                for group in groups:
                    for seed in SEEDS if group else [0]:
                        positions = run.layout(group, seed) if group else []
                        data = robot.initialize(model, positions, robot.PARK)
                        rgb = robot.draw(camera, data, "top")
                        assert rgb.dtype == np.uint8 and rgb.shape == (500, 1000, 3)
                        raw = rgb.tobytes()
                        (cache / f"{group}-{seed}").write_bytes(zlib.compress(raw, 1))
                    print("Rendered", group or "background", flush=True)

        def load(group, seed):
            raw = zlib.decompress((cache / f"{group}-{seed}").read_bytes())
            return np.frombuffer(raw, dtype=np.uint8)

        empty = load(None, 0)
        archive = bytearray(zlib.compress(empty, 9))
        index = {"groups": GROUPS, "first": SEEDS.start, "base": len(archive), "rows": []}
        for seed in SEEDS:
            C, F, D = [load(group, seed) for group in GROUPS]
            payload = pack_delta(C, empty) + pack_delta(F, C) + pack_delta(D, C)
            frame = zlib.compress(payload, 9)
            index["rows"].append([len(archive), len(frame), digest(C), digest(F), digest(D)])
            archive.extend(frame)
        index["digest"] = digest(archive)
        (dest / "rgb.bin").write_bytes(archive)
        (dest / "rgb.json").write_text(json.dumps(index, separators=(',', ':'))+'\n')
        print("Sensor bytes", len(archive), index["digest"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--dest", type=Path, default=OUT)
    opts = parser.parse_args()
    capture(opts.source.resolve(), opts.dest)
