"""CPU-only 1-shot glyph matching. The gallery never sees another query."""

from pathlib import Path
import ctypes as ct
from functools import lru_cache
import numpy as np
from geometry import encode

ROOT = Path(__file__).resolve().parent


@lru_cache(maxsize=1)
def _backend():
    fn = ct.CDLL(str(ROOT / "_inkmatch.so")).batch
    fn.restype = ct.c_int
    fn.argtypes = [ct.c_void_p] * 3 + [ct.c_int] * 4
    return fn


def distances(q, g, threads=6):
    q, g = [np.ascontiguousarray(a, np.float32) for a in (q, g)]
    if not (
        q.ndim == g.ndim == 4
        and q.shape[2:] == g.shape[2:] == (88, 78)
        and q.shape[0] == g.shape[0]
    ):
        raise ValueError("expected [episode, image, 88, 78] features")
    n, m = q.shape[:2]
    k = g.shape[1]
    if min(n, m, k) < 1 or n * m * k > 1000000 or not 1 <= threads <= 32:
        raise ValueError("invalid batch size or thread count")
    raw = np.empty((n, m, k, 68), np.float32)
    if _backend()(q.ctypes.data, g.ctypes.data, raw.ctypes.data, n, m, k, threads):
        raise RuntimeError("could not start CPU workers")
    if not np.all(np.isfinite(raw)):
        raise ValueError("nonfinite scores")
    return raw


def channels(raw):
    # Compress heavy-tailed geometric residuals. Last ten terms are global shape gaps.
    z = np.log(0.001 + raw[..., 10:])
    a = np.log1p(raw[..., :10] * np.array([2, 2, 0.5, 0.2, 1, 1, 50, 30, 25, 25]))
    return np.concatenate([z, a], -1)


def context(gg):
    # Estimate how easily each template matches other templates, excluding itself.
    k = gg.shape[1]
    if k < 2 or gg.shape[2] != k:
        raise ValueError("need a square gallery of at least 2 examples")
    z = channels(gg)
    return (z.sum(axis=2) - np.einsum("biik->bik", z))[:, None] / (k - 1)


def features(qg, ctx):
    z = channels(qg)
    return np.concatenate([z, np.broadcast_to(ctx, z.shape)], -1)


def weights():
    return np.fromfile(ROOT / "metric.f32", dtype="<f4").astype(float).reshape(136)


def score(qg, ctx, w):
    # Smaller is better, scores are distances up to an additive constant.
    return features(qg, ctx) @ w


class Gallery:
    """One exemplifying grayscale array per distinct label. No network calls."""

    def __init__(self, images, labels=None, threads=6):
        self.g = np.stack([encode(im) for im in images])[None]
        self.labels = list(range(self.g.shape[1])) if labels is None else list(labels)
        if (
            len(set(self.labels)) != len(self.labels)
            or len(self.labels) != self.g.shape[1]
        ):
            raise ValueError("provide one unique label per reference")
        self.threads = threads
        self.ctx = context(distances(self.g, self.g, threads))
        self.w = weights()

    def rank(self, image):
        raw = distances(encode(image)[None, None], self.g, self.threads)
        cost = score(raw, self.ctx, self.w)[0, 0]
        return [
            dict(
                label=self.labels[i],
                cost=float(cost[i]),
                gap_to_best=float(cost[i] - cost.min()),
            )
            for i in np.argsort(cost, kind="stable")
        ]
