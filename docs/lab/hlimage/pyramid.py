"""Portable float32 OpenCV pyramid arithmetic for the Phase 2 image sizes."""
import numpy as np


def madd(x, scale, y):
    # Exact product by 6 or 7 for this range, one rounding after the add.
    return (x.astype(np.float64) * scale + y).astype(np.float32)


def down(image):
    src = np.pad(image, 2, mode='reflect')
    a, b, c, d, e = (src[:, j:j+image.shape[1]:2] for j in range(5))
    # The vectorized interior processes four centers per block. The two
    # borders and the tail have a different order of additions.
    side = (b + d) * 4
    h = madd(c, 6, side) + a + e
    inside = slice(1, 1 + (c.shape[1] - 2) // 4 * 4)
    h[:, inside] = madd(c[:, inside], 6, (side + (a + e))[:, inside])
    a, b, c, d, e = (h[j:j+image.shape[0]:2] for j in range(5))
    return (4 * ((b + d) + c) + ((a + e) + (c + c))) / 256


def up(image):
    m, n = image.shape
    h = np.empty((m, 2*n), dtype=np.float32)
    h[:, 0] = madd(image[:, 0], 6, image[:, 1] * 2)
    h[:, 1:-1:2] = (image[:, :-1] + image[:, 1:]) * 4
    h[:, 2:-2:2] = madd(image[:, 1:-1], 6, image[:, :-2]) + image[:, 2:]
    h[:, -2] = madd(image[:, -1], 7, image[:, -2])
    h[:, -1] = 8 * image[:, -1]
    prev = np.concatenate((h[1:2], h[:-1]))
    nxt = np.concatenate((h[1:], h[-1:]))
    out = np.empty((m*2, n*2), dtype=np.float32)
    out[::2] = (madd(h, 6, prev) + nxt) / 64
    out[1::2] = (h + nxt) / 16
    return out
