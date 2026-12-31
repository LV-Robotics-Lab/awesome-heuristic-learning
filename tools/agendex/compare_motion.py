"""Compare two independent loops, then isolate policy arithmetic on identical inputs."""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np

from reference import CELL, INDICES, encoded
from dynamic import KINDS, LAB


def digest(array):
    return hashlib.sha256(array.tobytes()).hexdigest()


def paths(rows):
    return hashlib.sha256(encoded([[r["calls"], r["control"]["lines"]] for r in rows]).encode()).hexdigest()


def same_inputs(receipt, spec, obj):
    """Replay observations, never actions. The simulator and viewer do not import this file."""
    from dynamic_grasping.candidate4 import create
    from dynamic_grasping.scene import environment, sample_layout
    from live import Live

    env = environment(receipt["kind"], sample_layout(receipt["seed"]))
    assert digest(env) == receipt["environment_sha256"]
    controller = create("XHand", spec)
    cloud = obj["cloud"]
    calls, errors, control = [], [], Counter()

    def observation(row):
        # Explicit non-fused float32 dot products match WASM's world_object.
        # The native BLAS may fuse multiply-add. Accept only identical bytes.
        r = np.asarray(row["rot"], dtype="<f4").reshape(3, 3)
        points = (cloud[:, [0]] * r[:, 0] + cloud[:, [1]] * r[:, 1]
                  + cloud[:, [2]] * r[:, 2] + np.asarray(row["pos"], dtype="<f4"))
        assert digest(points) == row["cloud_sha256"]
        control["verified_clouds"] += 1
        trace.clear()
        calls.clear()
        return points

    def compare(row):
        control["matching_paths"] += calls == row["calls"][1:]
        control["matching_lines"] += row["control"]["lines"] == trace.lines

    trace = Live(lambda root, path: calls.append(root + " › " + path))
    try:
        for row in receipt["scans"]:
            ok = controller.ready(observation(row), env)
            assert ok == row["ready"]
            control["matching_ready"] += 1
            compare(row)
        for row in receipt["frames"]:
            u = controller.step(row["t"], observation(row), env, np.asarray(row["q"]))
            errors.append(np.abs(u - row["u"]))
            compare(row)
    finally:
        trace.close()
    err = np.array(errors)
    assert err.shape == (481, 19) and np.isfinite(err).all()
    assert control["matching_ready"] == len(receipt["scans"])
    assert control["matching_lines"] == control["matching_paths"] == control["verified_clouds"]
    assert err.max() <= 1e-6
    return {**control, "support_sha256": digest(env), "joint_targets": int(err.size), "max_target_rad": float(err.max()),
            "mean_target_rad": float(err.mean()), "within_1e-6_rad": int(np.sum(err <= 1e-6))}


def describe(trial):
    frames = trial["frames"]
    out = trial["result"]
    assert out["warnings"] == 0 and out["timeout"] is False
    assert len(frames) == 481 and [r["t"] for r in frames] == list(range(481))
    assert len(trial["wait"]) == out["waited"]
    assert len(trial["scans"]) == 1 + out["waited"] // 4
    assert all(r["ready"] == (j == len(trial["scans"]) - 1) for j, r in enumerate(trial["scans"]))
    assert np.allclose([r["sec"] for r in frames], (np.arange(481) + out["waited"]) / 120,
                       atol=1e-9, rtol=0)
    count, first = 0, None
    for r in frames:
        count = count + 1 if r["touch"] and r["lift_m"] >= .1 else 0
        assert r["count"] == count
        if count >= 121 and first is None:
            first = r["t"]
    assert out["success"] == (first is not None) and out["best"] == max(r["count"] for r in frames)
    return dict(wait_frames=out["waited"], scans=len(trial["scans"]),
                elapsed_s=round(frames[-1]["sec"], 7),
                estimate_mm_s=1000 * out["report"]["speed"],
                longest_hold=out["best"], first_pass_tick=first,
                success=out["success"], final_lift_mm=1000 * frames[-1]["lift_m"],
                warnings=out["warnings"],
                commands_sha256=digest(np.asarray([f["u"] for f in frames], "<f8")),
                paths_sha256=paths(frames), calls=sum(len(f["calls"]) for f in frames),
                lines=sum(len(f["control"]["lines"]) for f in frames))


def stats(a, b):
    def delta(field):
        return np.array([x[field] for x in a]) - np.array([x[field] for x in b])

    return dict(max_position_mm=1000 * np.linalg.norm(delta("pos"), axis=1).max(),
                max_angle_rad=np.abs(delta("q")).max(),
                max_target_rad=np.abs(delta("u")).max(),
                max_cloud_centroid_mm=1000 * np.linalg.norm(delta("cloud_mean"), axis=1).max(),
                equal_lines=sum(x["control"]["lines"] == y["control"]["lines"] for x, y in zip(a, b)),
                equal_calls=sum(x["calls"] == y["calls"] for x, y in zip(a, b)),
                equal_contact=sum(x["touch"] == y["touch"] for x, y in zip(a, b)),
                equal_count=sum(x["count"] == y["count"] for x, y in zip(a, b)))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("upstream", type=Path)
    p.add_argument("results", type=Path)
    args = p.parse_args()
    source = args.upstream.resolve()
    os.environ["AG_ROBOTS_ROOT"] = str(source / "assets/robots")
    sys.path[:0] = [str(source / "experiments/cross_embodiment"), str(LAB)]
    from simulation import rigs, objects
    spec = rigs.build(CELL)
    rows = []
    for kind in KINDS:
        for index in INDICES:
            obj = objects.prepare(source / "assets/sample_objects/mug.urdf", index)
            a, b = [json.loads((args.results / f"{env}-{kind}-{index}.json").read_text())
                    for env in ("native", "chrome")]
            for key in ("seed", "index", "kind", "layout"):
                assert a[key] == b[key]
            row = dict(scene=kind, index=index, seed=b["seed"], layout=b["layout"],
                       original_cli=a["official"], native=describe(a), chrome=describe(b),
                       by_control_tick=stats(a["frames"], b["frames"]),
                       identical_inputs=same_inputs(b, spec, obj), browser_steps=b["evidence"])
            rows.append(row)
            print(kind, index, row["identical_inputs"])
    report = dict(commit="d0ca3214d900e2d0169bf88c6ff218debdd81a1c", native_runtime=a["versions"],
                  chrome=b["chrome"], trials=rows)
    (args.results / "motion.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
