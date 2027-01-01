"""Verify all six holdout runs and build the small, per-seed comparison table."""

import argparse
import csv
import hashlib
import json
import struct
from pathlib import Path
from statistics import mean

HERE = Path(__file__).resolve().parent
SEEDS = range(1000, 1050)
POLICIES = {53: "cpg_warpfb", 54: "cpg_warpfb@walk", 55: "cpg_reset",
            56: "cpg", 57: "fsm", 65: "mpc"}
CHECKS = {"actionError": "action", "stateError": "state",
          "fixedInput": "same_input", "fixedAction": "same_action"}


def read(path):
    return [json.loads(s) for s in path.read_text().splitlines() if s.strip()]


def index(rows):
    result = {(r["policy"], r["seed"]): r for r in rows}
    expected = {(p, n) for p in POLICIES.values() for n in SEEDS}
    assert len(result) == len(rows) and set(result) == expected
    return result


def report(rows):
    return {"meanReturn": mean(r["score"] for r in rows),
            "falls": sum(r["fell"] for r in rows), "steps": sum(r["steps"] for r in rows),
            "meanSpeed": mean(r["speed"] for r in rows)}


def load(checkout):
    pins = json.loads((HERE / "files.json").read_text())
    path = "results/trials.jsonl"
    assert hashlib.sha256((checkout / path).read_bytes()).hexdigest() == pins["source"][path]
    runs = {row["trial"]: row for row in read(checkout / path) if row["split"] == "holdout"}
    assert {i: row["policy"] for i, row in runs.items()} == POLICIES
    return pins, runs


def verify(pair, row, seed):
    a, b = pair
    assert a["trial"] == b["trial"] == row["trial"]
    assert a["recorded"] == row["scores"][seed - 1000]
    assert a["exact"] == (round(a["score"], 2) == a["recorded"])
    assert 0 <= b["reset"] < 1e-12
    for r in pair:
        assert 0 < r["steps"] <= 1000
        assert r["fell"] or r["steps"] == 1000
        assert 0 <= r["flight"] <= 1 and 0 <= r["effort"] <= 1
        assert all(len(r[k]) == 64 for k in ("ctrl", "state"))
    assert b["stops"] >= b["steps"] * 3
    checked = b["policy"] != "mpc" or seed in (1000, 1008)
    assert b.get("reference", False) == checked == ("fixedInput" in b)
    if b["policy"] != "mpc":
        assert b["fixedInput"]["count"] == 0 and b["virtual"] == b["candidates"] == 0
    else:
        audit = b["inspection"]
        assert b["virtual"] == audit["previewSteps"]
        assert b["candidates"] == b["steps"] * 12 == audit["trials"]
        assert (audit["forcedSteps"] > 0) == checked
        assert 0 <= audit["maxScoreError"] < 1e-8 and 0 <= audit["poseError"] < 1e-10


def csv_row(a, b):
    out = dict(policy=a["policy"], trial=a["trial"], seed=a["seed"], published=a["recorded"])
    for name, r in (("native", a), ("chrome", b)):
        for field in ("score", "steps", "fell", "speed", "ctrl", "state"):
            out[name + "_" + field] = r[field]
    for key in ("stops", "firstStrike", "firstFlight", "reset", "virtual", "candidates", "reference"):
        out[key] = b.get(key)
    for key, name in CHECKS.items():
        for field in ("first", "over", "max", "count"):
            out[name + "_" + field] = b.get(key, {}).get(field)
    for field in ("fallen", "forcedSteps", "maxScoreError", "poseError"):
        out["forecast_" + field] = b.get("inspection", {}).get(field)
    return out


def stats(row, native, web):
    keys = ("chrome", "python", "numpy")
    assert all(all(r[k] == web[0][k] for k in keys) for r in web)
    fixed = [(a, b) for a, b in zip(native, web) if "fixedInput" in b]
    events = sorted({i + 1 for r in web for i in r["coverage"]})
    paired = list(zip(native, web))
    info = {
        "trial": row["trial"], "published": {
            "meanReturn": row["mean"], "falls": row["falls"], "meanSpeed": row["speed"]
        },
        "native": report(native), "chrome": report(web),
        "traceStops": sum(r["stops"] for r in web), "linesVisited": events,
        "linesAvailable": web[0]["lines"],
        "maxResetError": max(r["reset"] for r in web),
        "sameFallFlag": sum(a["fell"] == b["fell"] for a, b in paired),
        "sameSteps": sum(a["steps"] == b["steps"] for a, b in paired),
        "publishedRoundedNative": sum(r["exact"] for r in native),
        "publishedRoundedChrome": sum(round(b["score"], 2) == a["recorded"] for a, b in paired),
        "maxReturnGap": max(abs(a["score"] - b["score"]) for a, b in paired),
        "sameCommandStreams": sum(a["ctrl"] == b["ctrl"] for a, b in paired),
        "sameStateStreams": sum(a["state"] == b["state"] for a, b in paired),
        "sameActionStateStreams": sum(b["fixedAction"]["count"] == 0 for b in web),
        "probesOnOffMatched": len(fixed),
        "sameInputComponents": 6 * sum(a["steps"] for a, _ in fixed),
        "sameInputDifferences": sum(b["fixedInput"]["count"] for _, b in fixed),
        "sameInputMaxError": max(b["fixedInput"]["max"] for _, b in fixed),
    }
    if row["policy"] == "mpc":
        info["probedSeeds"] = [a["seed"] for a, _ in fixed]
        info["inspection"] = {
            k: (max if k in ("maxScoreError", "poseError") else sum)(r["inspection"][k] for r in web)
            for k in web[0]["inspection"]
        }
    return info


def checkpoints(work, site, native, browser):
    """Select four frames from one independently verified native rerun."""
    assert native["policy"] == browser["policy"] == "cpg"
    assert native["seed"] == browser["seed"] == 1004
    raw = (work / "runs" / "cpg-1004.bin").read_bytes()
    samples = list(struct.iter_unpack("<24d", raw))
    assert len(samples) == native["steps"] == 1000
    for key, fmt, cols in (("ctrl", "<6f", slice(6)), ("state", "<18d", slice(6, None))):
        body = b"".join(struct.pack(fmt, *r[cols]) for r in samples)
        assert hashlib.sha256(body).hexdigest() == native[key]
    frames = {}
    for key, step in (("state", browser["stateError"]["first"]),
                      ("action", browser["actionError"]["first"]),
                      ("threshold", browser["actionError"]["over"]),
                      ("end", native["steps"])):
        if not step:
            continue
        frames[key] = dict(step=step, motors=samples[step - 1][:6], state=samples[step - 1][6:])
    data = json.dumps(frames, indent=2, allow_nan=False)
    (site.parent / "checkpoints.js").write_text(
        "// Native Python, Basic, seed 1004. Display only. See tools/walker2d-cpg/summarize.py.\n"
        + "export const checkpoints=" + data + ";\n")


def build(checkout, work, output, site):
    if not __debug__:
        raise RuntimeError("Assertions must be enabled for verification.")
    pins, records = load(checkout)
    native, web = [index(read(work / k)) for k in ("native.jsonl", "chrome.jsonl")]
    ui = json.loads((work / "ui.json").read_text())
    assert not ui["errors"]
    assert all(not r["overlap"] and not r["overflow"] for r in ui["results"])
    assert all(r["ok"] and r["height"] > 80 and not r["overlap"] and not r["overflow"]
               for r in ui["reviews"])
    assert {d["key"] for d in ui["drift"]} == {"state", "action", "threshold", "end"}
    assert all(d["inView"] and d["drawn"] and not d["overlap"] and not d["overflow"]
               for d in ui["drift"])
    assert len(ui["verification"]) == 3 and all(r["fit"] for r in ui["verification"])
    sample = web[POLICIES[53], 1000]
    browser = {k: sample[k] for k in ("chrome", "python", "numpy")}
    assert all(all(v[k] == browser[k] for k in browser) for v in web.values())
    results = {s: {} for s in SEEDS}
    table = []
    summary = {"commit": pins["commit"], "seeds": [min(SEEDS), max(SEEDS)],
               "native": records[53]["versions"], "web": browser, "controllers": {}}
    for trial, name in POLICIES.items():
        a, b = [], []
        for seed in SEEDS:
            key = (name, seed)
            pair = native[key], web[key]
            verify(pair, records[trial], seed)
            a.append(pair[0])
            b.append(pair[1])
            table.append(csv_row(*pair))
            results[seed][name] = [pair[0]["recorded"]] + [
                [round(r["score"], 2), r["steps"] if r["fell"] else 0] for r in pair]
        summary["controllers"][name] = stats(records[trial], a, b)
    output.mkdir(parents=True, exist_ok=True)
    with (output / "trials.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(table[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(table)
    summary["csvSHA256"] = hashlib.sha256((output / "trials.csv").read_bytes()).hexdigest()
    for label, data in (("summary", summary), ("ui", ui)):
        raw = json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2)
        (output / (label + ".json")).write_text(raw + "\n")
    site.parent.mkdir(parents=True, exist_ok=True)
    checkpoints(work, site, native["cpg", 1004], web["cpg", 1004])
    site.write_text(json.dumps(results, allow_nan=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("work", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--site", type=Path, required=True)
    args = parser.parse_args()
    build(args.checkout, args.work, args.output, args.site)
