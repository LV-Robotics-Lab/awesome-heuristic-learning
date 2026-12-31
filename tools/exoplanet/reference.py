"""Produce local-only, disposable CPython references for browser.mjs."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
from score import FILES, TEST_SHA, stars, metrics

ROOT = Path(__file__).resolve().parents[2] / "docs/lab/exoplanet"
sys.path.insert(0, str(ROOT))
import bridge


def main(repo, test, work):
    pa.set_io_thread_count(1)
    pa.set_cpu_count(1)
    rows, curves, actual = stars(test)
    work.mkdir(parents=True, exist_ok=True)
    sheet = json.loads((Path(__file__).parent / "metrics.json").read_bytes())
    expected = {m["file"]:m for m in sheet["models"]}
    table = json.loads((ROOT / "stars.json").read_bytes())
    meta = pq.read_table(test, columns=["star_id","period_days","duration_hrs"], use_threads=False)
    info = {r["star_id"]:r for r in meta.to_pylist()}
    report = dict(test=TEST_SHA, runtime=json.loads(bridge.load(ROOT)), models=[])
    flux = np.column_stack([curves[k] for k in "GLOE"]).astype("<f4")
    assert flux.tobytes() == (ROOT / "flux.bin").read_bytes()
    for row, m, y in zip(rows, table, actual, strict=True):
        r = info[row["star_id"]]
        assert m == [row["star_id"], row["mission"], r["period_days"], r["duration_hrs"], int(y)]
    for name in FILES:
        ref = expected[name]
        source = (repo / name).read_bytes()
        assert source == (ROOT / "upstream" / (Path(name).name + ".txt")).read_bytes()
        assert hashlib.sha256(source).hexdigest() == ref["sha256"]
        size = len(source)
        record = dict(size=size, steps=[], predictions="", stars=len(rows), nonfinite=[])
        preds, ranks = [], []
        with (work / f"{size}.bin").open("wb") as dest:
            for i, row in enumerate(flux):
                bridge.begin(size, row)
                steps = []
                for pos in bridge.steps[size]:
                    raw, data = bridge.advance()
                    event = json.loads(raw)
                    assert event["pos"] == pos
                    steps.append(dict(pos=pos, n=len(data)//8, calls=event["calls"], dtype=event["dtype"]))
                    dest.write(data)
                assert event["checked"] and event["pred"] == bool(np.frombuffer(data,"<f8")[0])
                preds.append(event["pred"])
                ranks.append(event["rank"])
                score = np.frombuffer(data,"<f8")[1]
                if not np.isfinite(score):
                    record["nonfinite"].append(dict(id=table[i][0], raw=str(score),
                                                    rank=event["rank"], pred=event["pred"]))
                if i == 0:
                    record["steps"] = steps
                assert steps == record["steps"]
        pred = np.array(preds, dtype=bool)
        record["predictions"] = hashlib.sha256(pred.tobytes()).hexdigest()
        record["metrics"] = metrics(actual, pred, np.array(ranks))
        nested = [path[1:] for s in record["steps"] for path in s["calls"] if len(path) > 2]
        assert nested == ([["k","std"]]*4 if size == 141 else [["S","std"]]*13)
        assert record["predictions"] == ref["predictions"]
        assert record["metrics"] == ref["metrics"]
        print(size, "B", record["metrics"], len(record["nonfinite"]), "non-finite", flush=True)
        report["models"].append(record)
    (work / "trace.json").write_text(json.dumps(report, separators=(",",":")) + "\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("repo", type=Path)
    p.add_argument("test", type=Path)
    p.add_argument("work", type=Path)
    args = p.parse_args()
    main(args.repo, args.test, args.work)
