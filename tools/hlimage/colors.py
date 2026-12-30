import cv2
import numpy as np
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'docs/lab/hlimage'))
from hsv import hsv

cv2.setNumThreads(1)
colors = np.arange(64 * 4096, dtype=np.uint32).reshape(-1, 64)
image = np.empty((*colors.shape, 3), np.uint8)
image[:, :, 0] = colors & 255
image[:, :, 1] = colors >> 8
error = np.zeros(3, int)
for index in range(64):
    image[:, :, 2] = (colors >> 16) + 4 * index
    diff = cv2.cvtColor(image, cv2.COLOR_BGR2HSV) != hsv(image)
    error += diff.sum(axis=(0, 1))
print('16,777,216 colors. Mismatches per channel', error.tolist())
assert not np.any(error)
