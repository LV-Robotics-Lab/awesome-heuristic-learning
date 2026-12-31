"""Summarize native, paired Node and Chrome runs without any motion data."""
import csv
import hashlib
import json
import sys
from pathlib import Path

tool = Path(__file__).resolve().parent
private = Path(sys.argv[1]).resolve()
destination = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else private
published = "results/sim_gate_dance1_subject3.csv"
pins = json.loads((tool / "pins.json").read_text())
assert hashlib.sha256((private / published).read_bytes()).hexdigest() == pins[published]


def indexed(rows):
    results = {(r["condition"], int(r["seed"])): r for r in rows}
    assert len(results) == 70
    assert set(seed for _, seed in results) == set(range(42, 47))
    return results


def metrics(row):
    return [float(row[k]) for k in ("joint_error_deg", "max_tilt_deg")]


def rounded(row):
    a, b = metrics(row)
    return [round(a, 2), round(b, 1)]


def discrepancy(a, b):
    return [abs(x-y) for x,y in zip(a, b)]


def maxima(vectors):
    return list(map(max, zip(*vectors)))


def exact(vectors):
    return [list(c).count(0) for c in zip(*vectors)]


author = indexed(csv.DictReader((private / published).read_text().splitlines()))
native = indexed(csv.DictReader((private / "native.csv").read_text().splitlines()))
node_report = json.loads((private / "paired.json").read_text())
chrome_report = json.loads((private / "chrome.json").read_text())
node = indexed(node_report.pop("trials"))
chrome = indexed(chrome_report.pop("trials"))
assert author.keys() == native.keys() == node.keys() == chrome.keys()
summary = []
native_deltas, js_deltas, publication_deltas = [], [], []
for key, original in author.items():
    c, n, j = chrome[key], native[key], node[key]
    for r in (original, n, j, c):
        assert r["result"] == "complete" and float(r["seconds"]) == 18.6
    assert c["updates"] == j["updates"] == 3721 and c["steps"] == j["steps"] == 18600
    assert c["events"] == 78132 and max(j["errors"]) < 1e-9
    native_deltas.append(discrepancy(rounded(n), metrics(original)))
    js_deltas.append(discrepancy(metrics(j), metrics(c)))
    publication_deltas.append(discrepancy(rounded(c), metrics(original)))
    assert rounded(c) == rounded(j) == metrics(original), key
    assert max(js_deltas[-1]) < 1e-6
    if key[0] not in ("noise", "random", "noise_delay20", "all"):
        assert max(native_deltas[-1]) == 0
    record = dict(condition=key[0], seed=key[1], seconds=c["seconds"], updates=c["updates"],
                  physics_steps=c["steps"], trace_events=c["events"])
    for label, row in [("native", n), ("node", j), ("chrome", c)]:
        record[label + "_result"] = row["result"]
        for field in ("joint_error_deg", "max_tilt_deg"):
            record[label + "_" + field] = row[field]
    record["chrome_matches_published_precision"] = int(rounded(c) == metrics(original))
    for label, diff in zip(["angle", "kp", "kd", "feedforward"], j["errors"]):
        record["paired_max_abs_" + label] = diff
    summary.append(record)

result = {
    "publisher": "d8d49ca71bb942029c98166ef3deeb31d15816c5",
    "robot": "1eb6642e3f3fdfb7fb13a9794fd6a2dd93ea0e7d",
    "motion_dataset": "ce1572906efe6157840e8474d5a0d7aa87481e74",
    "clip": "g1/dance1_subject3.csv",
    "mujoco": "4.2.0",
    "metrics_order": ["joint_rmse_deg", "peak_tilt_deg"],
    "printed_decimals": [2, 1],
    "completed_per_engine": len(summary),
    "browser": {**chrome_report, "events": sum(r["events"] for r in chrome.values()),
                "physics_steps": sum(r["steps"] for r in chrome.values()),
                "axis_order": "zyx", "published_equal_at_printed_precision": exact(publication_deltas)},
    "native": {"published_equal_at_printed_precision": exact(native_deltas),
               "max_published_abs_deg": [round(k, 3) for k in maxima(native_deltas)]},
    "node_vs_chrome_max_abs_deg": maxima(js_deltas),
    "paired_fields": ["position_rad", "kp", "kd", "feedforward_Nm"],
    "node_vs_original_controller": node_report,
}
if (private / "axis-order.csv").is_file():
    diagnostic = list(csv.DictReader((private / "axis-order.csv").read_text().splitlines()))
    assert len(diagnostic) == 20
    for row in diagnostic:
        key = row["condition"], int(row["seed"])
        assert row["result"] == "complete" and float(row["seconds"]) == 18.6
        assert metrics(row) == metrics(author[key])
    result["explicit_zyx_diagnostic"] = {"trials": len(diagnostic), "both_metrics_equal": len(diagnostic)}
destination.mkdir(exist_ok=True, parents=True)
with (destination / "trials.csv").open("w", newline="") as f:
    writer = csv.DictWriter(f, list(summary[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(summary)
report = json.dumps(result, indent=2) + "\n"
(destination / "report.json").write_text(report)
print(report)
