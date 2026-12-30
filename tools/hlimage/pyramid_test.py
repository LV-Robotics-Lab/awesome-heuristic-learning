from pathlib import Path
import sys
import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'docs/lab/hlimage'))
from pyramid import down, up

cv2.setNumThreads(1)
rng = np.random.default_rng(20261230)
for n in (64, 32, 16):
    mismatch = np.zeros((n//2,n//2),np.int64)
    other = np.zeros((n,n),np.int64)
    for i in range(256):
        src = (rng.random((n,n),dtype=np.float32)*255)
        dest = cv2.pyrDown(src)
        mismatch += dest != down(src)
        other += cv2.pyrUp(dest) != up(dest)
    print('Width',n,'down, up mismatches',mismatch.sum(),other.sum())
    assert not (mismatch.any() or other.any())
