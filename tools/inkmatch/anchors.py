"""Diagnostic only. Compare the prefix of geometry.encode on the same pixels.

The ordinary UI and the published score comparison never load these fixtures.
Cross-platform calibration here serves to localize differences, without
substituting external scores or intermediate arrays in either end-to-end run.
"""
from pathlib import Path
from zipfile import ZipFile
import ast
import hashlib
import io
import json
import numpy as np


def prefix(geo):
    # Copy the actual sampling block through p = xy[take]. In the diagnostic
    # only, permit the two native scale factors to be supplied before L27.
    tree = ast.parse(Path(geo.__file__).read_bytes(), "geometry.py")
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "encode")
    fn.args.args.append(ast.arg(arg="fixed"))
    fn.args.defaults.append(ast.Constant(value=None))
    prep = ast.parse("if fixed is not None:\n    scale = fixed").body
    ret = ast.parse("return skeleton, scale, take, p").body
    fn.body = [n for n in fn.body if n.lineno <= 26] + prep + [
        n for n in fn.body if 27 <= n.lineno <= 38
    ] + ret
    tree.body = [fn]
    d = vars(geo).copy()
    exec(compile(ast.fix_missing_locations(tree), "sampling-prefix", "exec"), d)
    return d["encode"]


def measure(encode, images):
    rows = []
    for img in images:
        sk, scale, take, p = encode(img)
        h = np.frombuffer(hashlib.sha256(sk.tobytes()).digest(), np.uint8)
        rows.append((h, scale, np.asarray(take, np.int32), p))
    keys = ["skeleton", "scale", "take", "sites"]
    return dict(zip(keys, map(np.stack, zip(*rows))))


def powers():
    # Test the two pow calls at L25 on every possible positive image span,
    # independently of all labels, actual outlines and splits.
    out=[]
    for n in range(1,105):
        size=np.array([n,n],np.float32)
        a=np.maximum(size,1)**0.55
        b=size.max()**0.45
        assert a.dtype==np.float32 and b.dtype==np.float32
        out.append([float(a[0]),float(b)])
    return out


def native_anchors(src, data, work):
    import sys
    from prepare import manifest, exact
    exact(src)
    sys.path.insert(0, str(src.resolve()))
    import cv2
    import geometry
    from trials import decode
    cv2.setNumThreads(1)
    encode = prefix(geometry)
    paths, _ = manifest(src)
    (work/"powers.json").write_text(json.dumps(powers())+"\n")
    for split, episodes in paths.items():
        with ZipFile(data/("episodes.zip" if split == "official" else "omni_eval.zip")) as z:
            for i, episode in enumerate(episodes):
                ims = np.stack([decode(z,k) for k in episode])
                result = measure(encode, ims)
                with np.load(work/f"{split}-{i}.npz", allow_pickle=False) as target:
                    # Confirm the diagnostic prefix reproduces the full
                    # native program for every image in every episode.
                    np.testing.assert_array_equal(result["sites"], target["x"][...,:2])
                np.savez(work/f"{split}-{i}-sites.npz", **result)
        print(split, len(episodes) * 40, "drawings", flush=True)


def site_report(name, paths, fixture):
    if name not in archives:
        archives[name] = ZipFile(ROOT/name)
    ims = np.stack([trials.decode(archives[name], k) for k in json.loads(paths)])
    get = prefix(geometry)
    obs = measure(get, ims)
    expected = dict(np.load(io.BytesIO(fixture.to_py()), allow_pickle=False))
    masks = {k:np.any(obs[k] != v, axis=tuple(range(1,v.ndim))) for k,v in expected.items()}
    changed_order = masks["take"]
    new_sites = (np.sort(obs["take"]) != np.sort(expected["take"])).any(axis=1)
    mismatched = masks["sites"]
    fixed = 0
    for i in np.where(mismatched)[0]:
        p = get(ims[i], expected["scale"][i])[-1]
        fixed += int(np.array_equal(p, expected["sites"][i]))
    return json.dumps(dict(
        images=len(ims), changed_skeleton=int(masks["skeleton"].sum()),
        changed_scale=int(masks["scale"].sum()), changed_indices=int(changed_order.sum()),
        changed_index_set=int(new_sites.sum()), changed_positions=int(mismatched.sum()),
        restored_positions_with_native_scale=fixed,
        max_scale_delta=float(np.abs(obs["scale"]-expected["scale"]).max()),
    ))


def probe_scores(fixture):
    # Test table alignment in isolation, with identical inputs first after
    # encoding, then again after matching. No true labels reach either path.
    data = dict(np.load(io.BytesIO(fixture.to_py()), allow_pickle=False))

    def recompute(gallery, query):
        return np.stack([v[0] for v in predict(query[None], full.context(gallery[None])).values()])

    x = data["x"][None]
    g, q = x[:,:20], x[:,20:]
    gg, raw = full.distances(g,g,1)[0], full.distances(q,g,1)[0]
    new = recompute(gg, raw)
    post = recompute(data["gallery"], data["query"])
    old = data["scores"]

    def differences(a,b):
        gap = lambda z: np.diff(np.sort(z[0])[:, :2],axis=1).ravel()
        return dict(
            max_score_delta=np.abs(a-b).max(axis=(1,2)).tolist(),
            top_changes=[(np.flatnonzero(x!=y)+1).tolist() for x,y in zip(a.argmin(-1),b.argmin(-1))],
            review_changes=(np.flatnonzero((gap(a)>=2)!=(gap(b)>=2))+1).tolist(),
        )

    return json.dumps(dict(
        gallery_delta=float(np.abs(gg-data["gallery"]).max()),
        query_delta=float(np.abs(raw-data["query"]).max()),
        from_native_sites=differences(new,old),
        from_native_channels=differences(post,old),
    ))


if __name__ == "__main__" and 'ink_batch' not in globals():
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("images", type=Path)
    parser.add_argument("work", type=Path)
    a=parser.parse_args()
    native_anchors(a.source, a.images, a.work)
