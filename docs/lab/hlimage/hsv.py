"""Portable OpenCV BGR8 -> HSV8 matching the ARM64 reference for 64px rows."""
import numpy as np


def _scales(factor, divisor):
    # 8-bit reciprocal estimate followed by a single SIMD refinement.
    x = np.arange(1, 256) * divisor
    frac, exp = np.frexp(x.astype(np.float64))
    bucket = np.floor(frac * 512) + 0.5
    est = np.floor(131072.0 / bucket + 0.5) / 256.0
    r = np.ldexp(est, -exp).astype(np.float32)
    inv = r * (2.0 - r * x.astype(np.float32))
    return np.r_[0, np.rint(inv * (factor << 12)).astype(np.int32)]


_SAT = _scales(255, 1)
_HUE = _scales(180, 6)


def hsv(image):
    b, g, r = image.transpose(2, 0, 1).astype(np.int32)
    v = np.maximum(np.maximum(r, g), b)
    d = v - np.minimum(np.minimum(r, g), b)
    sector = np.where(v == r, g - b, np.where(v == g, b - r + 2 * d, r - g + 4 * d))
    h = ((sector * _HUE[d] + 2048) >> 12) % 180
    s = (d * _SAT[v] + 2048) >> 12
    return np.stack([h, s, v], axis=2).astype(np.uint8)
