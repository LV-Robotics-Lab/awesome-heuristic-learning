"""Compare native and browser execution without sending a trajectory to the site."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path

import numpy as np


def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def summarize(frames, receipt):
    n = receipt["result"]
    return dict(best=n["best"], success=n["success"], feasible=n["report"]["feasible"],
                warnings=n["warnings"], first_qualifying_tick=next(f["t"] for f in frames if f["touch"]),
                first_success_tick=next(f["t"] for f in frames if f["count"] >= 121),
                peak_lift_mm=1000 * max(f["lift_m"] for f in frames),
                final_lift_mm=1000 * frames[-1]["lift_m"],
                gain_before=frames[0]["control"]["gain"], gain_after=frames[-1]["control"]["gain"],
                correction_mm=[1000 * x for x in frames[-1]["control"]["applied"]],
                joint_history_sha256=digest([[f["q"], f["u"]] for f in frames]))


def compare(root, index):
    def read(mode):
        return json.loads((root / f"{mode}-{index}.json").read_text())

    native, chrome = read("native"), read("chrome")
    a, b = native["frames"], chrome["frames"]
    assert native["official_q_u_and_cloud_means_equal"]
    assert len(a) == len(b) == 481
    count = Counter()
    for t, (x, y) in enumerate(zip(a, b, strict=True)):
        assert x["t"] == y["t"] == t
        assert x["touch"] == y["touch"] and x["count"] == y["count"]
        assert x["control"]["lines"] == y["control"]["lines"], (index, t, "line visits")
        assert x["calls"] == y["calls"], (index, t, "call paths")
        assert len(x["u"]) == len(y["u"]) == len(x["q"]) == len(y["q"]) == 19
        count["lift_contact_checks"] += 1
        count["line_visits"] += len(x["control"]["lines"])
        count["call_paths"] += len(x["calls"])

    def delta(key):
        diff = np.asarray([f[key] for f in a]) - np.asarray([f[key] for f in b])
        assert np.isfinite(diff).all()
        return diff

    distances = np.linalg.norm(delta("pos"), axis=1)
    max_diff = dict(position_mm=1000 * distances.max(), position_tick=int(distances.argmax()),
                    lift_mm=1000 * np.abs(delta("lift_m")).max(), rotation_matrix=np.abs(delta("rot")).max(),
                    joint_angle_rad=np.abs(delta("q")).max(), target_rad=np.abs(delta("u")).max(),
                    cloud_centroid_mm=1000 * np.linalg.norm(delta("cloud_mean"), axis=1).max())
    for receipt in [native, chrome]:
        assert receipt["result"]["success"] and receipt["result"]["report"]["feasible"]
        assert receipt["result"]["warnings"] == 0
    return dict(index=index, chrome_version=chrome["chrome"], native_runtime=native["versions"],
                native_matches_simulate_npz=True, equal_events=dict(count),
                ordered_trace_sha256=digest([[f["control"]["lines"], f["calls"]] for f in a]),
                gate_sha256=digest([[f["touch"], f["count"]] for f in a]),
                native=summarize(a, native), chrome=summarize(b, chrome),
                maximum_difference=max_diff)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("results", type=Path)
    args = parser.parse_args()
    trials = [compare(args.results, i) for i in (20000, 20001)]
    (args.results / "comparison.json").write_text(json.dumps(trials, indent=2, allow_nan=False) + "\n")
    for trial in trials:
        print(trial["index"], trial["equal_events"], trial["maximum_difference"])
