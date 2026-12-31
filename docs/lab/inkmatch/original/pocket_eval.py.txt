"""Single-query evaluations for Pocket, with a fresh image holdout."""

import argparse, csv, json
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from zipfile import ZipFile
import numpy as np
from files import ROOT, get
from predict import official, expanded, exclusion
from trials import compare, decode
from pocket import Pocket, weights, REVIEW_GAP
from inkmatch import weights as full_weights, score
from fit_pocket import select


def excluded_paths():
    seen = set()
    for file, columns in [
        ("redraw", ["source"]),
        ("control", ["query", "true_ref"]),
        ("expanded", ["query", "true_reference"]),
    ]:
        with (ROOT / "evidence" / (file + ".csv")).open() as fp:
            for row in csv.DictReader(fp):
                seen.update(row[c] for c in columns)
    return seen


def fresh():
    rng = np.random.default_rng(74013)
    skip = excluded_paths()
    assert len(skip) == 8640 and exclusion() <= skip
    groups = defaultdict(lambda: defaultdict(list))
    sets = []
    with ZipFile(get("omni_eval.zip")) as z:
        for name in sorted(z.namelist()):
            if (
                not name.startswith("images_evaluation/")
                or not name.endswith(".png")
                or name in skip
            ):
                continue
            _, a, c, _ = name.split("/")
            groups[a][c].append(name)
        for chars in groups.values():
            for names in chars.values():
                rng.shuffle(names)
            while True:
                order = [c for c in chars if len(chars[c]) >= 2]
                if len(order) < 20:
                    break
                rng.shuffle(order)
                order.sort(key=lambda c: len(chars[c]), reverse=True)
                chosen = order[:20]
                rng.shuffle(chosen)
                refs = [chars[c].pop() for c in chosen]
                query = [chars[c].pop() for c in chosen]
                rng.shuffle(query)
                sets.append(refs + query)
        assert len(np.unique(sets)) == len(sets) * 40
        return np.stack(sets), [
            np.stack([decode(z, k) for k in names]) for names in sets
        ]


def portable(images):
    p = Pocket(images[:20])
    return np.stack([p.costs(q) for q in images[20:]])


def predict(out, split):
    keys, images = dict(official=official, expanded=expanded, fresh=fresh)[split]()
    print("Starting", split, keys.shape, flush=True)
    raw, ctx = compare(images, workers=5)
    costs = select(raw, ctx) @ weights()
    v1 = score(raw, ctx, full_weights())
    lite = raw[..., 56]
    evidence = {}
    if split == "official":
        with ProcessPoolExecutor(5) as pool:
            pycost = np.stack(list(pool.map(portable, images)))
        evidence["portable"] = pycost
    out.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        out / (split + ".npz"),
        keys=keys,
        pocket=costs,
        ink=v1,
        polynomial=lite,
        **evidence
    )


def summarize(out, split):
    d = dict(np.load(out / (split + ".npz")))
    keys = d.pop("keys")
    if split == "official":
        with (ROOT / "evidence" / "official.csv").open() as fp:
            records = list(csv.DictReader(fp))
        np.testing.assert_array_equal(
            keys[:, 20:].ravel(), [r["query"] for r in records]
        )
        y = np.array([int(r["true_index0"]) for r in records]).reshape(-1, 20)
        abc = np.array([r["alphabet"] for r in records]).reshape(-1, 20)
    else:
        classes = [[k.rsplit("/", 1)[0] for k in row] for row in keys]
        y = np.array([[row[:20].index(c) for c in row[20:]] for row in classes])
        abc = np.array([[k.split("/")[1] for k in row[20:]] for row in keys])
    if split == "fresh":
        assert not set(keys.ravel()).intersection(excluded_paths())
        assert len(np.unique(keys)) == keys.size
    else:
        base = np.load(ROOT / "evidence" / (split + ".npz"))
        np.testing.assert_array_equal(keys, base["keys"])
        np.testing.assert_array_equal(d["ink"].argmin(2), base["cost"].argmin(2))
    assert np.all(np.sort(y, axis=1) == np.arange(20))
    assert np.all(abc == abc[:, :1])
    pred = {k: v.argmin(2) for k, v in d.items()}
    good = {k: p == y for k, p in pred.items()}

    def count(mask):
        return dict(
            n=int(mask.sum()), **{k: int(v[mask].sum()) for k, v in good.items()}
        )

    gaps = np.diff(np.sort(d["pocket"], axis=2)[..., :2], axis=2).squeeze(-1)
    keep = gaps >= REVIEW_GAP
    stats = dict(
        all=count(np.ones_like(keep)),
        accepted=count(keep),
        review=count(~keep),
        only_pocket=int((good["pocket"] & ~good["ink"]).sum()),
        only_ink=int((~good["pocket"] & good["ink"]).sum()),
        by_alphabet={a: count(abc == a) for a in np.unique(abc)},
    )
    if "portable" in d:
        stats["port_disagreements"] = int((pred["portable"] != pred["pocket"]).sum())
        stats["port_review_disagreements"] = int(
            (
                (
                    np.diff(np.sort(d["portable"], axis=2)[..., :2], axis=2).squeeze(-1)
                    >= REVIEW_GAP
                )
                != keep
            ).sum()
        )
    with (out / (split + ".csv")).open("w", newline="") as fp:
        w = csv.writer(fp)
        w.writerow(
            [
                "episode",
                "alphabet",
                "query",
                "true_index0",
                "true_reference",
                *pred,
                "pocket_gap",
                "review",
            ]
        )
        for i, j in np.ndindex(y.shape):
            w.writerow(
                [
                    i + 1,
                    abc[i, j],
                    keys[i, j + 20],
                    y[i, j],
                    keys[i, y[i, j]],
                    *[v[i, j] for v in pred.values()],
                    gaps[i, j],
                    int(not keep[i, j]),
                ]
            )
    (out / (split + ".json")).write_text(json.dumps(stats, indent=2) + "\n")
    print(split, {k: v for k, v in stats.items() if k != "by_alphabet"}, flush=True)
    return stats


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("split", choices=["official", "fresh", "expanded"])
    p.add_argument("--out", type=Path, default=Path("rerun/pocket"))
    a = p.parse_args()
    predict(a.out, a.split)
    summarize(a.out, a.split)
