"""Reproducible, within-alphabet episodes with no shared glyphs across draws of an alphabet."""

from collections import defaultdict
from zipfile import ZipFile
import numpy as np
import cv2


def decode(z, k):
    return cv2.imdecode(np.frombuffer(z.read(k), np.uint8), cv2.IMREAD_GRAYSCALE)


def episodes(path, repeat=2, seed=3391, exclude=()):
    rng = np.random.default_rng(seed)
    data = defaultdict(lambda: defaultdict(list))
    with ZipFile(path) as z:
        for k in sorted(z.namelist()):
            if k.startswith("images_") and k.endswith(".png") and k not in exclude:
                _, a, c, _ = k.split("/")
                data[a][c].append(k)
        for a, chars in data.items():
            if len(chars) < 20:
                continue
            sets = [rng.permutation(keys) for keys in chars.values()]
            for t in range(repeat):
                pair = np.array(
                    [
                        sets[i][2 * t : 2 * t + 2]
                        for i in rng.choice(len(sets), 20, False)
                    ]
                )
                y = rng.permutation(20)
                keys = np.concatenate((pair[:, 0], pair[y, 1]))
                yield a, t, keys, np.stack([decode(z, k) for k in keys]), y


def _encode_images(images):
    from geometry import encode

    return np.stack([encode(im) for im in images])


def compare(images, workers=8):
    """Images only. No IDs, class labels, file paths or episode numbers."""
    from concurrent.futures import ProcessPoolExecutor
    from inkmatch import distances, context

    with ProcessPoolExecutor(workers) as p:
        x = np.stack(list(p.map(_encode_images, images)))
    k = x.shape[1] // 2
    g, q = x[:, :k], x[:, k:]
    ctx = context(distances(g, g, workers))
    raw = distances(q, g, workers)
    return raw, ctx
