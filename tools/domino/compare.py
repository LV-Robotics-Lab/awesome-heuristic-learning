"""Compare each prediction and both MuJoCo outcomes before computing totals."""
import argparse
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPLITS = {"example": [50006], "new": range(36000, 37000), "shift2": range(65000, 65256)}
FIELDS = ["ok", "last", "count", "steps"]


def read(path, seeds):
    with path.open() as f:
        rows = list(csv.DictReader(f))
    result = {int(x["seed"]): x for x in rows}
    assert len(result) == len(rows) and set(result) == set(seeds), path
    return result


def unpack(x, author=False):
    if author:
        return (int(x["final_index"]), float(x["final_yaw"]),
                *(int(x[p + "_" + k]) for p in ("initial", "final")
                  for k in ("ok", "furthest", "count", "steps")))
    return (int(x["i"]), float(x["angle"]),
            *(int(x[k + lane]) for lane in "01" for k in FIELDS))


def mismatch(a, b):
    return [i for i, (x, y) in enumerate(zip(a, b, strict=True)) if
            not (abs(x - y) < 1e-12 if i == 1 else x == y)]


def report(runs):
    return dict(total=len(runs), baseline=sum(r[2] for r in runs),
                policy=sum(r[6] for r in runs), rescued=sum(r[6] > r[2] for r in runs),
                spoiled=sum(r[6] < r[2] for r in runs))


def main(root, work, output):
    keys = [seed for seeds in SPLITS.values() for seed in seeds]
    native, chrome = [read(work / f"{file}.csv", keys) for file in ("native", "chrome")]
    columns = ["i", "angle"] + [k + lane for lane in "01" for k in FIELDS]
    summary = {}
    output.mkdir(parents=True, exist_ok=True)
    with (output / "trials.csv").open("w") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["split", "seed"] + [p + "_" + c for p in ("author", "native", "chrome")
                                             for c in columns] + ["fma"])
        for split, seeds in SPLITS.items():
            pub = read(root / f"evolve/{split}-paired.csv", seeds) if split != "example" else None
            rows = []
            ref_diff, browser_diff = {}, {}
            for seed in seeds:
                a, b = unpack(native[seed]), unpack(chrome[seed])
                orig = unpack(pub[seed], True) if pub else ()
                if pub and (d := mismatch(orig, a)):
                    ref_diff[seed] = [columns[i] for i in d]
                if d := mismatch(a, b):
                    browser_diff[seed] = [columns[i] for i in d]
                writer.writerow([split, seed, *(orig or [""] * len(a)), *a, *b, chrome[seed]["fma"]])
                rows.append((orig, a, b))
            summary[split] = {
                "author": report([r[0] for r in rows]) if pub else None,
                "native": report([r[1] for r in rows]),
                "chrome": report([r[2] for r in rows]),
                "chrome_fma": sum(int(chrome[s]["fma"]) for s in seeds),
                "native_vs_author": ref_diff, "chrome_vs_native": browser_diff,
            }
            print(split, summary[split]["chrome"], "differing rows", len(ref_diff), len(browser_diff))
    (output / "results.json").write_text(json.dumps(summary, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("work", type=Path)
    parser.add_argument("--out", type=Path, default=HERE)
    args = parser.parse_args()
    main(args.source, args.work, args.out)
