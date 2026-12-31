"""Check a manual transcription of the 453 B controller in @meowsu24's figure.

Requires a local transcription matching the documented bytes. No MJCF or
simulated outcome is assumed. See README for the distinction.
"""
from argparse import ArgumentParser
import ast
from hashlib import sha256
import json
import math
from pathlib import Path
import struct

import numpy as np

SOURCE = "31e775fa96f85ff7394edd82c0f7161eb5aeb369e9cae8598169f3249d35f957"
PAYLOAD = "a92917bc3c60d01e80299a27451dc99eec6ecde7438479233088c67914cde130"


def decode(code):
    if sha256(code).hexdigest() != SOURCE or len(code) != 453:
        raise ValueError("Transcription differs from the reviewed file.")
    data, = [v.value for v in ast.walk(ast.parse(code)) if isinstance(v, ast.Constant)
             and isinstance(v.value, bytes)]
    if sha256(data).hexdigest() != PAYLOAD:
        raise ValueError("Pose codes differ.")
    return struct.unpack("<81H", data)


def reference(codes):
    centers = [1, -.75, .7, .85, -.06, .95, .61, 0, .88, .55, .08, .93, .7, .11, .97]
    scales = [.29, .5, .42] + [.48, .19, .39] * 4
    stage1 = [0.] * 20
    stage2 = [0.] * 20
    for idx in codes:
        angles = [x + a * math.sin(idx * (k + 1)**2)
                  for k, (x, a) in enumerate(zip(centers, scales))]
        targets = []
        for k in range(0, 15, 3):
            targets.extend(angles[k:k+3])
            targets.append(.62 * angles[k+2])
        for _ in range(9):
            for j, target in enumerate(targets):
                stage1[j] = .6 * stage1[j] + .4 * target
                stage2[j] = (stage2[j] + stage1[j]) / 2
            yield tuple(stage2)


def compare(code):
    codes = decode(code)
    model = {}
    exec(compile(code, "transcribed.py", "exec"), model)
    expected = np.array(list(reference(codes)))
    assert expected.shape == (729, 20) and np.isfinite(expected).all()
    n = np.arange(1, 730, dtype=np.int64)
    initial_contribution = (3 * .6**n - 2 * .5**n)[:, None]
    checks = []
    for initial in (np.zeros(20), np.arange(1., 21) / 64):
        commands = np.array(list(model["play"](initial.copy())))
        assert commands.shape == expected.shape
        error = abs(commands - expected - initial_contribution * initial).max()
        assert error < 1e-13
        checks.append(dict(probe=initial.tolist(), max_abs_error=float(error)))
    return dict(numpy=np.__version__, transcription_sha256=SOURCE, table_sha256=PAYLOAD,
                bytes=len(code), pose_codes=len(codes), frames=len(expected),
                joints=expected.shape[1], duration_at_50_hz=len(expected)/50, tests=checks)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("transcription", type=Path)
    print(json.dumps(compare(parser.parse_args().transcription.read_bytes()), indent=2))
