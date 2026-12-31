"""Prepare source assets, image paths and a separate answer key.

No glyph pixels, class costs, local deformations or predicted labels are
included. Images are decoded by Chrome from pinned Omniglot archives.
"""
import argparse
import csv
import gzip
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DOC = ROOT/"docs/lab/inkmatch"
LOCK = json.loads((HERE/"lock.json").read_bytes())
SPLITS = dict(fresh=94, official=20, expanded=160)
FILES = ("geometry.py", "inkmatch.py", "match.cpp", "pocket.py", "fit_pocket.py",
         "pocket_eval.py", "trials.py", "ink_lite.py")
WEIGHTS = ("pocket.i4", "metric.f32")


def digest(b):
    return hashlib.sha256(b).hexdigest()


def exact(src):
    for name, h in LOCK["hashes"].items():
        if digest((src/name).read_bytes()) != h:
            raise ValueError("Incorrect source at " + name)


def manifest(src):
    paths, labels = {}, {}
    for split, count in SPLITS.items():
        with (src/f"evidence/pocket/{split}.csv").open() as f:
            rows = list(csv.DictReader(f))
        assert len(rows) == 20*count
        paths[split], labels[split] = [], []
        for n in range(count):
            r = rows[n*20:n*20+20]
            assert all(int(x["episode"]) == n+1 and x["alphabet"] == r[0]["alphabet"] for x in r)
            truth = [int(x["true_index0"]) for x in r]
            assert sorted(truth) == list(range(20))
            refs = [r[truth.index(i)]["true_reference"] for i in range(20)]
            q = [x["query"] for x in r]
            assert len(set(refs+q)) == 40
            paths[split].append(refs+q)
            # Navigation targets only. Never sent to the scoring worker.
            mistakes = [[i for i,x in enumerate(r) if int(x[method])!=truth[i]]
                        for method in ["pocket","ink","polynomial"]]
            labels[split].append([r[0]["alphabet"], truth, mistakes])
    return paths, labels


def prepare(src, dest):
    exact(src)
    paths, labels = manifest(src)
    loc = {}
    def emit(path, data):
        (dest/path).parent.mkdir(exist_ok=True, parents=True)
        (dest/path).write_bytes(data)
        loc[path] = digest(data)
    for k in ("LICENSE","NOTICE.md",*FILES,*WEIGHTS):
        path = f"original/{k}" + (".txt" if k in FILES else "")
        emit(path, (src/k).read_bytes())
    for key, values in [("paths", paths),("labels", labels)]:
        raw = json.dumps(values, separators=(",", ":")).encode()
        emit(key+".bin", gzip.compress(raw,mtime=0))
    # Optional arithmetic fixture generated independently of all glyphs.
    assert digest((dest/"powers.f32").read_bytes()) == "51561a8b0428255a4156ca75e3f5e7a9da60311cc25d1786374e01115c3dfb88"
    for key in ["bridge.py", "match.wasm", "powers.f32"]:
        loc[key] = digest((dest/key).read_bytes())
    revision = LOCK["omniglot"]
    archives = {}
    pins = json.loads((src/"sources.json").read_bytes())
    for k in ["episodes.zip","omni_eval.zip"]:
        pin = pins[k]
        prefix = "https://raw.githubusercontent.com/brendenlake/omniglot/master/"
        assert pin["url"].startswith(prefix)
        archives[k] = [pin["url"][len(prefix):], pin["sha256"]]
    rows = [
        "// Generated from the pinned InkMatch release by tools/inkmatch/prepare.py.",
        "export const revision='"+LOCK["revision"]+"';",
        "export const omni='"+revision+"';",
        "export const archives="+json.dumps(archives, indent=2)+";",
        "export const digests="+json.dumps(loc, indent=2)+";",
    ]
    (dest/"hashes.js").write_text("\n".join(rows)+"\n")
    for name in loc:
        print(name,(dest/name).stat().st_size)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("source", type=Path)
    ap.add_argument("--out", type=Path, default=DOC)
    args = ap.parse_args()
    prepare(args.source, args.out)
