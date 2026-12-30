import numpy as np


def shape(points, floor):
    xy = points[:, :2].astype(float)
    heights = points[:, 2].astype(float) - floor
    h = max(0.001, float(heights.max()))
    _, axes = np.linalg.eigh(np.cov(xy.T))
    angle = np.arctan2(*axes[:, 0][::-1]) + np.arange(12) * np.pi / 12
    spans = np.ptp(xy @ np.stack((np.cos(angle), np.sin(angle))), axis=0)
    k = np.argmin(spans)
    w, l = spans[k], spans[(k + 6) % 12]
    return dict(
        h=h * 1000,
        w=w * 1000,
        length=l * 1000,
        aspect=l / max(0.001, w),
        bulk=1000 * (0.75 * w + 0.25 * h),
        ratio=h / max(0.001, w),
    )
