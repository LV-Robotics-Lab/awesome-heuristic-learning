"""A 16-coefficient, signed four-bit comparison rule for one-shot galleries.

Standalone Python path. Requires ink_lite.py and pocket.i4 next to this file.
No project C++ build, benchmark images or v1 parameter file required.
"""

from pathlib import Path
import numpy as np
import cv2
from skimage.morphology import skeletonize
from ink_lite import describe, distance

REVIEW_GAP = 2.0


def unpack(blob):
    if len(blob) != 8:
        raise ValueError("expected eight bytes")
    val = np.frombuffer(blob, "u1")
    codes = np.column_stack((val >> 4, val & 15)).ravel().astype(int)
    return np.where(codes < 8, codes, codes - 16)


def weights():
    return unpack(Path(__file__).with_suffix(".i4").read_bytes())


def descriptor(image):
    base = describe(image)
    ink = image < 128
    sk = skeletonize(ink).astype("u1")
    y, x = np.nonzero(sk)
    w, h = np.ptp(x), np.ptp(y)
    side = max(w, h)
    count = cv2.filter2D(sk, -1, np.ones((3, 3), "u1")) - sk
    contours, tree = cv2.findContours(
        ink.astype("u1"), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE
    )
    holes = [
        cv2.contourArea(c)
        for c, t in zip(contours, tree[0])
        if t[3] >= 0 and cv2.contourArea(c) > 7
    ]
    stats = np.array(
        [
            len(x) / side,
            np.log((w + 2) / (h + 2)),
            (count[y, x] == 1).sum(),
            cv2.connectedComponents(sk)[0] - 1,
            len(holes),
            sum(holes) / side**2,
        ]
    )
    p = base[0]
    d = ((p[:, None] - p) ** 2).sum(2)
    smooth = []
    for step in range(4):
        m = (1 + d / (0.44 * (1 - 0.12 * step)) ** 2) ** -3
        smooth.append(m / m.sum(1, keepdims=True))
    return base, stats, smooth


def elastic(a, b):
    (p, h, _), _, sa = a
    (q, g, _), _, sb = b
    dx, dy = (q[None] - p[:, None]).transpose(2, 0, 1)
    penalty = 0.016 * (
        (h * h).sum(1)[:, None] + (g * g).sum(1) - 2 * h @ g.T
    ) + 0.08 * (dx * dx + dy * dy)
    u, v = np.zeros_like(p), np.zeros_like(q)
    for t in range(5):
        x = (dx - u[:, 0, None]) ** 2 + (dy - u[:, 1, None]) ** 2
        y = (dx + v[:, 0]) ** 2 + (dy + v[:, 1]) ** 2
        cost = (x + y) * 0.5 + penalty
        if t == 4:
            return max(cost.min(1).mean(), cost.min(0).mean())
        u = sa[t] @ (q[cost.argmin(1)] - p)
        v = sb[t] @ (p[cost.argmin(0)] - q)


def compare(a, b):
    aligned = [distance(a[0], b[0]), elastic(a, b)]
    stats = np.log1p(np.abs(a[1] - b[1]) * [2, 2, 0.5, 1, 1, 50])
    return np.r_[np.log(0.001 + np.array(aligned)), stats]


class Pocket:
    def __init__(self, images, labels=None):
        self.refs = [descriptor(im) for im in images]
        n = len(self.refs)
        self.labels = list(range(n)) if labels is None else list(labels)
        if not 2 <= n <= 128 or len(self.labels) != n or len(set(self.labels)) != n:
            raise ValueError("need 2 to 128 unique labels and one example each")
        w = weights()
        self.local = w[:8]
        self.bias = np.zeros(n)
        for j, a in enumerate(self.refs):
            for i in range(j):
                adjustment = (compare(a, self.refs[i]) @ w[8:]) / (n - 1)
                self.bias[i] += adjustment
                self.bias[j] += adjustment

    def costs(self, image):
        q = descriptor(image)
        return np.array([compare(q, r) @ self.local for r in self.refs]) + self.bias

    def predict(self, image):
        c = self.costs(image)
        i, j = np.argsort(c, kind="stable")[:2]
        gap = float(c[j] - c[i])
        return dict(
            label=self.labels[i],
            runner_up=self.labels[j],
            gap=gap,
            review=gap < REVIEW_GAP,
        )
