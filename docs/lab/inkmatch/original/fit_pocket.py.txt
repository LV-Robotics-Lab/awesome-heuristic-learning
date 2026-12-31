"""Refit the small metric using the exact background folds and channels of v1."""

import argparse, json
from pathlib import Path
import numpy as np
from trials import episodes, compare
from files import get
from inkmatch import features
from fit import solve
from pocket import unpack

CHANNELS = np.array([56, 41, 0, 1, 2, 4, 5, 6])


def select(raw, ctx):
    cols = (CHANNELS - 10) % 68
    return features(raw, ctx)[..., np.r_[cols, 68 + cols]]


def train(x, y):
    match = np.eye(20, dtype=bool)[y]
    w = solve(x[match], x[~match])
    near = np.argsort(np.where(match, np.inf, x @ w), axis=2)[..., :7]
    hard = np.take_along_axis(x, near[..., None], axis=2)
    w = solve(x[match], hard.reshape(-1, 16))
    return np.rint(7 * w / np.abs(w).max()).astype(np.int8)


def pack(w):
    w = np.asarray(w)
    if w.shape != (16,) or not np.all((w >= -7) & (w <= 7) & (w == np.rint(w))):
        raise ValueError("expected 16 signed integer coefficients in [-7,7]")
    v = w.astype("i1").view("u1") & 15
    return ((v[::2] << 4) | v[1::2]).tobytes()


def evaluate(raw, ctx, abc, y, out):
    out.mkdir(exist_ok=True, parents=True)
    x = select(raw, ctx)
    fold = np.unique(abc, return_inverse=True)[1] % 5
    cost = np.empty(y.shape + (20,))
    for i in range(5):
        test = fold == i
        cost[test] = x[test] @ train(x[~test], y[~test])
    w = train(x, y)
    code = pack(w)
    np.testing.assert_array_equal(w, unpack(code))
    (out / "pocket.i4").write_bytes(code)
    good = cost.argmin(2) == y
    margin = np.diff(np.sort(cost, 2)[..., :2], axis=2).squeeze()
    results = dict(
        n=int(y.size),
        hits=int(good.sum()),
        packed_hex=code.hex(),
        gaps={
            str(t): [int((margin >= t).sum()), int(good[margin >= t].sum())]
            for t in [0.5, 1, 1.5, 2, 2.5, 3, 4, 5]
        },
    )
    (out / "pocket_dev.json").write_text(json.dumps(results, indent=2) + "\n")
    print(results)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--out", default=Path("refit"), type=Path)
    args = p.parse_args()
    abc, _, _, images, y = zip(*episodes(get("omni_background.zip"), 9, 3391))
    evaluate(*compare(images), abc, np.stack(y), args.out)
