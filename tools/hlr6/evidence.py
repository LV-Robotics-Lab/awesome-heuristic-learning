"""Join fixed-reply, fixed-pose and live Runner checks without conflating them."""
from argparse import ArgumentParser
from collections import Counter
import json
from math import isfinite
from pathlib import Path

from compare import read, save_json
from source import COMMIT, WITNESSES


def table(file, required):
    records = json.loads(file.read_text())
    table = {row["case"]: row for row in records}
    assert len(records) == len(table) and set(table) == set(required)
    return table


def check_replies(root, native):
    by_id = table(root/"transport.json", WITNESSES)
    wasm = table(root/"identical.json", WITNESSES)
    samples = []
    total = Counter()
    for key in WITNESSES:
        ref, host, fixed = native[key], by_id[key], wasm[key]
        steps = ref["steps"]
        frames = len(ref["trace"])
        assert host["steps"] == fixed["steps"] == steps
        assert host["frames"] == frames
        assert host["command"] == ref["command_sha256"]
        assert host["phase"] == ref["phase_sha256"]
        a, b = fixed["rows"]
        assert not a["probe"] and b["probe"] and a["events"] == steps < b["events"]
        assert a["command"] == b["command"] and a["phase"] == b["phase"] == host["phase"]
        assert b["samePhase"] and b["sameCommand"] == (b["command"] == host["command"])
        assert a["sent"] == b["sent"] == frames and a["privateFrames"] == b["privateFrames"]
        assert a["batches"] == b["batches"] == host["batches"]
        assert all(isfinite(b[k]) for k in ("max", "maxRad", "maxOpening", "mae"))
        assert b["max"] == max(b["maxRad"], b["maxOpening"])
        assert 0 <= b["changed"] <= steps * 14
        total.update(steps=steps, controls=steps*14, images=frames, changed=b["changed"],
                     matching_phases=int(b["samePhase"]), matching_controls=int(b["sameCommand"]),
                     equal_with_probes=1)
        samples.append(dict(case=key, task=ref["task"], steps=steps, frames=frames,
                            native_sha256=host["command"], browser_sha256=b["command"],
                            phase_sha256=b["phase"], max_angle_rad=b["maxRad"],
                            max_finger_mm=b["maxOpening"] * 1000,
                            private_images=b["privateFrames"], batches=b["batches"],
                            native_corrections=host["corrections"], retries=host["reapproach"]))
    return dict(cases=len(samples), totals=total,
                max_angle_rad=max(x["max_angle_rad"] for x in samples),
                max_finger_mm=max(x["max_finger_mm"] for x in samples), by_case=samples)


def check_optics(root, native):
    measured = json.loads((root/"optics.json").read_text())
    planned = [(k, item["tick"], item["view"]) for k in WITNESSES for item in native[k]["trace"]]
    assert [(r["case"],r["tick"],r["view"]) for r in measured] == planned
    rows = []
    for view in range(6):
        items = [r for r in measured if r["view"] == view]
        def total(k):
            return sum(x[k] for x in items)
        n = 384*384*3*len(items)
        assert n and total("union") > 0
        rows.append(dict(view=view, frames=len(items), channel_count=n, equal_values=total("exact"),
                         mean_abs=total("sum")/n, max_abs=max(x["max"] for x in items),
                         different_pixels=total("diff"), threshold_union=total("union"),
                         threshold_iou=1-total("diff")/total("union")))
    return dict(frames=len(measured), different_pixels=sum(x["different_pixels"] for x in rows),
                mean_abs=sum(r["sum"] for r in measured)/(len(measured)*384*384*3), views=rows)


def check_steps(root, browser, include_pilot):
    selected = WITNESSES + (["b-41","b-205","p-41","p-205"] if include_pilot else [])
    steps = table(root/"steps.json", selected)
    if include_pilot:
        browser.update(read(root/"pilot-browser.jsonl"))
    owners, helpers, lines = set(),set(),Counter()
    checks = []
    for k in selected:
        row, live = steps[k], browser[k]
        assert row["result"] == live["result"]
        assert row["trace"] == live["trace"]
        assert row["commands"] == live["command_sha256"]
        assert row["fixes"] == live["corrected"]
        assert row["batches"] == live["batches"]
        inv = row["invocations"]
        assert row["applied"] == live["steps"] == inv["output"]
        assert row["predicted"] == live["predicted"] == inv["armStep"] == inv["mjStep"]
        coverage = Counter({int(n):count for n,count in row["counts"].items()})
        expected = {159:len(row["trace"]), 164:row["applied"], 260:row["predicted"],
                    267:len(row["fixes"]), 271:row["applied"], 272:row["applied"], 275:1}
        for line, n in expected.items():
            assert coverage[line] == n, (k,line,n,coverage[line])
        owners.update(row["owners"])
        helpers.update(row["calls"])
        lines.update(coverage)
        checks.append(dict(case=k, first_event=row["focus"], reset_prefix=row["early"],
                           poses_checked=row["observed"], invocations=inv,
                           observations=len(row["trace"]), program_events=sum(coverage.values()),
                           controls_sha256=row["commands"], corrections=row["fixes"]))
    return dict(cases=len(checks), events=sum(lines.values()), lines=dict(sorted(lines.items())),
                poses_checked=sum(r["poses_checked"] for r in checks),
                owners=sorted(owners), calls=sorted(helpers), by_case=checks)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--pilot",action="store_true")
    a = p.parse_args()
    cpu = read(a.folder/"native.jsonl")
    browser = read(a.folder/"browser.jsonl")
    check = dict(commit=COMMIT,
                 fixed_camera_replies=check_replies(a.folder,cpu),
                 identical_scene_poses=check_optics(a.folder,cpu),
                 live_trace=check_steps(a.folder,browser,a.pilot))
    save_json(a.output,check)
    print("Fixed replies",check["fixed_camera_replies"]["totals"])
    print("Frames",check["identical_scene_poses"]["frames"])
    print("Runner",check["live_trace"]["events"],"events")
