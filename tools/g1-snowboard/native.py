"""Re-run original G1 snowboard simulations without any author output as input."""
import argparse
import csv
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import warnings

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / "docs/lab/g1-snowboard"
PINS = json.loads((LAB/"pins.json").read_text())
EXTRA = [
    {"trick":"double_front", "slope":38},
    {"trick":"double_front", "slope":38, "method":"linear"},
    {"trick":"double_back", "slope":39.5, "method":"closest"},
    {"trick":"fs360+mute","speed":16.16,"friction":1.1,"region":"lip"},
]


def checked(src, name, group):
    blob = (src/name).read_bytes()
    if hashlib.sha256(blob).hexdigest() != PINS[group][name]:
        raise ValueError("Unexpected file " + name)
    return blob


def validate(src, out, local):
    # Isolate imports. The only linked directory holds the checked Unitree meshes.
    for group in ("files", "expected"):
        for path in PINS[group]:
            data = checked(src, path, group)
            dest = local/path
            dest.parent.mkdir(exist_ok=True, parents=True)
            dest.write_bytes(data)
    (local/"assets/meshes").symlink_to((src/"assets/meshes").resolve(), target_is_directory=True)
    for row in (local/"assets/SHA256SUMS").read_text().splitlines():
        sha, name = row.split("  ")
        assert hashlib.sha256((local/"assets"/name).read_bytes()).hexdigest() == sha
    (local/"observe.py").write_bytes(checked(LAB, "observe.py", "adapters"))
    sys.path.insert(0, str(local))
    import observe
    import benchmark
    import check_results
    from protocols import nominal

    inputs = [vars(c) for c in nominal()] + EXTRA
    report = []
    nominal_rows = []
    for config in inputs:
        events = []
        with warnings.catch_warnings(record=True) as caught:
            plain = benchmark.evaluate(observe.config(config))
            last = observe.traced(config, events.append)
            events.append(last)
        assert plain == last["result"]
        if plain["group"] == "nominal":
            nominal_rows.append(plain)
        totals = {}
        for e in events:
            for c in e["calls"]:
                name = c["path"].split(" › ")[-1]
                totals[name] = totals.get(name, 0)+c["n"]
        assert totals["mj_step"] == 2*last["tick"]
        print(config["trick"], plain["method"], plain["slope"], plain["passed"],
              plain["errors"], len(events), "stops", len(caught), "warnings", flush=True)
        report.append(dict(
            config=config, result=plain, calls=totals,
            warnings=sorted({str(w.message) for w in caught}),
            stops=[[e["file"], e["pos"], e["kind"], e["owner"], e["tick"]] for e in events],
            q=[e["q"] for e in events], ctrl=[e["ctrl"] for e in events],
            force=[e["force"] for e in events]
        ))
    # Pass the complete nominal series to the owner's own checker.
    (local/"summary.json").write_text('{"suite":"nominal"}')
    with (local/"trials.csv").open("w", newline="") as file:
        w = csv.DictWriter(file, fieldnames=nominal_rows[0])
        w.writeheader()
        w.writerows(nominal_rows)
    assert check_results.compare(local)
    with gzip.open(out, "xt", compresslevel=1) as file:
        json.dump(dict(revision=PINS["sha"], native=json.loads(observe.describe()),
                       rows=report), file, allow_nan=False, separators=(",", ":"))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("output", type=Path)
    args = p.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        validate(args.checkout, args.output, Path(folder))
