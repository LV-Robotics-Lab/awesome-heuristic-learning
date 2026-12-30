"""Numerical check of the resizing step. No game, video or controller is used."""
import argparse
import hashlib
from pathlib import Path

import cv2
import numpy as np


def resize(frame):
    return cv2.resize(frame, (84, 84), interpolation=cv2.INTER_AREA)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--output', type=Path, help='Save the 32 synthetic resized arrays')
    p.add_argument('--compare', type=Path, help='Compare to another run of this script')
    args = p.parse_args()
    cv2.setNumThreads(1)
    # The nine contributing intensities in Jiayi Weng's test, reproduced with
    # synthetic input. https://github.com/sail-sg/envpool/pull/462#issuecomment-8088625760
    patch = np.zeros((210, 160), np.uint8)
    patch[115:118, 34:37] = 172
    patch[117, 34] = 32
    print('NumPy', np.__version__, 'OpenCV', cv2.__version__)
    print('Output at (46, 18)', int(resize(patch)[46, 18]))
    data = np.random.default_rng(0).integers(256, size=(32, 210, 160), dtype=np.uint8)
    assert hashlib.sha256(data).hexdigest() == '8cf42183b4491828ab412a082e15e730ec2dec8db7e32d6ee10da8420af3bb43'
    out = np.stack([resize(frame) for frame in data])
    print('Output SHA-256', hashlib.sha256(out).hexdigest())
    if args.compare:
        prev = np.fromfile(args.compare, dtype=np.uint8).reshape(out.shape)
        delta = np.abs(out.astype(np.int16)-prev)
        print('Changed pixels', np.count_nonzero(delta), 'of', out.size, 'largest difference', delta.max())
    if args.output:
        out.tofile(args.output)


if __name__ == '__main__':
    main()
