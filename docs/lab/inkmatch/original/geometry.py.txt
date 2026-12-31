"""Deterministic features for dark line drawings on a light background."""

import numpy as np, cv2
from skimage.morphology import skeletonize

N = 88
B = 12


def encode(image):
    image = np.asarray(image)
    if (
        image.ndim != 2
        or image.dtype != np.uint8
        or not 2 <= min(image.shape) <= max(image.shape) <= 512
    ):
        raise ValueError("expected a 2-D uint8 image up to 512 x 512")
    ink = image < 128
    skeleton = skeletonize(ink)
    yy, xx = np.nonzero(skeleton)
    if len(xx) < 2 or ink.mean() > 0.80:
        raise ValueError("insufficient ink")
    pts = np.column_stack((xx, yy)).astype("f")
    size = np.ptp(pts, 0)
    scale = np.maximum(size, 1) ** 0.55 * size.max() ** 0.45
    scale = np.maximum(scale, size.max() * 0.28)
    xy = (pts - (pts.min(0) + size * 0.5) * 0.6 - pts.mean(0) * 0.4) / scale
    d2 = np.full(len(xy), np.inf)
    i = np.argmax((xy * xy).sum(1))
    take = []
    for j in range(min(N, len(xy))):
        take.append(i)
        dist = xy - xy[i]
        d2 = np.minimum(d2, dist[:, 0] ** 2 + dist[:, 1] ** 2)
        i = d2.argmax()
    if len(take) < N:
        take = np.resize(take, N)
    p = xy[take]
    x, y = (xy[None, :, :] - p[:, None, :]).transpose(2, 0, 1)
    r = np.sqrt(x * x + y * y)
    a = np.arctan2(y, x) * (B / (2 * np.pi))
    k = np.floor(a).astype("i")
    t = a - k
    j = B * np.arange(N)[:, None]
    u = (k % B + j).ravel()
    v = ((k + 1) % B + j).ravel()

    def descriptor(rad):
        w = (r / rad) * np.exp(-1.5 * (r / rad) ** 2)
        hist = (
            np.bincount(u, (w * (1 - t)).ravel(), minlength=N * B)
            + np.bincount(v, (w * t).ravel(), minlength=N * B)
        ).reshape(N, B)
        hist = hist + 0.22 * (np.roll(hist, 1, 1) + np.roll(hist, -1, 1))
        return np.sqrt(hist / (hist.sum(1, keepdims=True) + 0.15))

    # Project the ink onto six axes. Each point sees how many strokes
    # lie on either side, with a soft window transverse to the ray.
    theta = np.arange(B // 2) * np.pi / (B // 2)
    basis = np.stack((np.cos(theta), np.sin(theta)))
    proj = xy @ basis
    dx = proj[None] - proj[take, None]
    across = (np.abs(dx) < 0.07) * (1 - np.minimum(np.abs(dx), 0.07) / 0.07)
    along = np.roll(dx, 3, 2)
    val = np.concatenate(
        [(across * (along > 0)).sum(1), (across * (along < 0)).sum(1)], 1
    )
    density = len(xy) / max(size.max(), 1)
    cross = np.sqrt(val / (size.max() * 0.07))
    sides = np.concatenate([(dx > 0).mean(1), (dx < 0).mean(1)], 1)
    # Angular signature with opposite rays collapsed.
    local = descriptor(0.067)
    tangent = np.sqrt(local[:, :6] ** 2 + local[:, 6:] ** 2)
    # Geometric extras: length, aspect, endpoints, junctions, islands and holes.
    sk = skeleton.astype("uint8")
    z = (cv2.filter2D(sk, -1, np.ones((3, 3), "u1")) - sk)[yy, xx]
    end = z == 1
    island = cv2.connectedComponents(sk)[0] - 1
    ct, hier = cv2.findContours(
        ink.astype("uint8"), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE
    )
    holes = [
        cv2.contourArea(c)
        for c, h in zip(ct, hier[0])
        if h[3] >= 0 and cv2.contourArea(c) > 7
    ]
    desc = np.array(
        [
            density,
            np.log((size[0] + 2) / (size[1] + 2)),
            end.sum(),
            (z >= 3).sum(),
            island,
            len(holes),
            sum(holes) / size.max() ** 2,
            ink.sum() / size.max() ** 2,
            *(xy.std(0)),
        ]
    )
    extras = np.zeros((N, 10))
    extras[:] = desc
    return np.column_stack(
        (
            p,
            descriptor(0.093),
            descriptor(0.235),
            descriptor(0.65),
            cross,
            sides,
            tangent,
            extras,
        )
    ).astype("f")
