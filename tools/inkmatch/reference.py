"""Native single-worker check of all three pinned InkMatch evaluations.

Run build.py inside the author checkout first. Use the original modules and
recreate the three splits. Keep private per-step comparisons outside the site.
"""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import platform
import sys
import time

import cv2
import numpy as np
import scipy
import skimage
from prepare import exact, manifest, SPLITS, LOCK

METHODS = ("pocket", "ink", "polynomial")


def sha(value):
    return hashlib.sha256(value.tobytes()).hexdigest()


def save(path, metadata):
    path.write_text(json.dumps(metadata, indent=2)+"\n")


def main(src, data, out, splits, limit):
    exact(src)
    sys.path.insert(0, str(src.resolve()))
    os.environ["INK_DATA"] = str(data.resolve())
    import pocket_eval as original
    from trials import _encode_images
    from inkmatch import context, distances, score, weights
    from pocket import REVIEW_GAP
    cv2.setNumThreads(1)
    out.mkdir(exist_ok=True, parents=True)
    version = dict(python=platform.python_version(), numpy=np.__version__, scipy=scipy.__version__,
                   cv2=cv2.__version__, skimage=skimage.__version__, machine=platform.machine())
    save(out/"versions.json", version)
    print(version, flush=True)
    paths, data_labels = manifest(src)
    for split in splits:
        start = time.monotonic()
        images_fn = getattr(original, split)
        keys, images = images_fn()
        assert keys.shape == (SPLITS[split], 40)
        np.testing.assert_array_equal(keys, paths[split])
        released = np.load(src/f"evidence/pocket/{split}.npz", allow_pickle=False)
        np.testing.assert_array_equal(keys, released["keys"])
        n = min(limit or len(keys), len(keys))
        rows = []
        for i in range(n):
            x = _encode_images(images[i])[None]
            assert x.shape == (1,40,88,78) and x.dtype == np.float32
            g, q = x[:,:20], x[:,20:]
            # The same grouping as trials.compare, one episode at a time.
            gg = distances(g, g, 1)
            ctx = context(gg)
            raw = distances(q, g, 1)
            metric = original.select(raw, ctx)
            costs = metric @ original.weights()
            v1 = score(raw, ctx, weights())
            lite = raw[...,56]
            table = np.stack([costs[0], v1[0], lite[0]])
            assert np.isfinite(table).all()
            rows.append(table)
            # Only this private test target stores intermediate arrays.
            np.savez(out/f"{split}-{i}.npz", gallery=gg[0], query=raw[0], ctx=ctx[0,0], x=x[0],
                     metric=metric[0], scores=table, pixels=np.array(sha(images[i])))
            if (i+1)%16==0 or i+1==n:
                print(split,i+1,n,round(time.monotonic()-start,1),"s",flush=True)
        actual = np.stack(rows)
        archived = np.stack([released[k][:n] for k in METHODS],axis=1)
        np.savez(out/f"{split}.npz", native=actual, archived=archived,
                 truth=np.array([v[1] for v in data_labels[split][:n]]))
        for method, name in enumerate(METHODS):
            a, b = actual[:,method], archived[:,method]
            print(name, np.sum(a.argmin(-1)!=b.argmin(-1)), "choices changed",
                  "max cost delta", np.abs(a-b).max(), flush=True)
        for costs in [actual[:,0], archived[:,0]]:
            gaps = np.diff(np.sort(costs, axis=-1)[..., :2], axis=-1)
            print("flagged", int((gaps<REVIEW_GAP).sum()), flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("source", type=Path)
    p.add_argument("images", type=Path)
    p.add_argument("work", type=Path)
    p.add_argument("--splits", choices=SPLITS, nargs="+",default=list(SPLITS))
    p.add_argument("--limit", type=int)
    a=p.parse_args()
    main(a.source,a.images,a.work,a.splits,a.limit)
