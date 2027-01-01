"""Summarize the three independent checks on the dedicated Booster T2 controller."""
import argparse
from pathlib import Path
import csv
import gzip
import json

import numpy as np


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("native", type=Path)
    p.add_argument("browser", type=Path)
    p.add_argument("results", type=Path)
    opt = p.parse_args()
    native = {(r["condition"], r["seed"]): r for r in json.loads((opt.native/"native.json").read_text())}
    records = lambda log: [json.loads(s) for s in (opt.browser/(log+".log")).read_text().splitlines()]
    same = {r["run"]: r for r in records("matched")}
    plain = dict(line.split() for line in (opt.browser/"twin.log").read_text().splitlines())
    rows = []
    for case in records("browser"):
        mode, seed = case["condition"], case["seed"]
        key = f"squat_and_reach-{mode}-{seed}"
        other = native.pop((mode, seed))
        match = same[key]
        assert case["traceSHA256"] == plain[key]
        assert case["steps"] == other["steps"] == case["decisions"] == 500
        assert case["lag_ms"] == other["lag_ms"]
        assert case["clock"] == "full" and case["physics"] == 2000
        assert match["count"] == 500*29 and match["stops"] == 0
        packet = np.frombuffer(gzip.decompress((opt.browser/f"booster-{mode}-{seed}.f64.gz").read_bytes()), "<f8").reshape(500,137)
        ref = np.load(opt.native/f"{mode}-{seed}.npz")
        assert np.isfinite(packet).all()
        distance = 1000*np.linalg.norm(packet[:,:3]-ref["q"][:,:3], axis=1)
        counts = case["counts"]
        rows.append(dict(
            condition=mode, seed=seed, base_delay_ms=case["lag_ms"],
            impulses=counts.get("E185",0), lost=counts.get("E177",0)-counts.get("E178",0),
            native_done=int(other["done"]), chrome_done=int(case["done"]),
            native_return=other["normalized_return"], chrome_return=case["normalized_return"],
            native_body_mm=1000*other["errors"]["body_position_m"],
            chrome_body_mm=1000*case["errors"]["body_position_m"],
            end_root_delta_mm=distance[-1], max_root_delta_mm=distance.max(),
            matched_rad_rms=match["rms"], matched_rad_max=match["maximum"],
            max_step=match["step"], max_joint=match["joint"],
            native_rad=match["native_rad"], chrome_rad=match["browser_rad"], chrome_sha256=plain[key]))
    assert not native and len(rows) == 18
    with opt.results.open("w") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(len(rows), "episodes")
    for field in ("native_done", "chrome_done", "end_root_delta_mm", "max_root_delta_mm",
                  "matched_rad_rms", "matched_rad_max", "lost", "impulses"):
        x = np.array([r[field] for r in rows])
        print(field, "total", x.sum(), "min", x.min(), "max", x.max(), "rms", np.mean(x*x)**.5)


if __name__ == "__main__":
    main()
