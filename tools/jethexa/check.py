"""Offline comparison of the public JetHexa records. Python 3.10+, stdlib only.

Only the two reviewed policy files are evaluated, after SHA-256 validation.
No simulator, hardware interface or executable from the checkout is launched.
"""

import argparse
import csv
import gzip
import hashlib
import json
import math
from pathlib import Path
import random
import statistics
import subprocess
import sys
import types


REV = "166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a"
DEV0 = "cab2a0d5109412ebc0bc16a04e53ed38551d6573"
DEV1 = "959c464f1932ae3ee62bb61407fbc15662e4bed4"
HOLD = "f34944a85e35cbc4ef86f1755e5cb13d553e9153"
BOARD = "99bc40a1716040e1c928489ae2d9ea3b4eca3fe8"
V0 = "319753a9b7d8d591cb3040432abfab689dd4514d2e1c26ca9ba09822bc63b437"
V1 = "81875c8c56dd3b4ecddb33c5599ceddd21f964b557dc9e79da6c01b64fcedf5b"
FREEZE = "5ecf091af9974029b8046b413c46fb2384a221978398e29b4db310deb38b0dfb"
SIM = "3c7ea9084c5b4b0e4c96017ccf8fd6888ddbff047df1f82c2eb0e22cb3a04b6c"
LOGS = "f05414e00be0860b74b97a7a4a26437aa171ea06237b6260ea205c7f6178121c"
DEVELOPMENT = [101, 102, 103]
GROUPS = [
    ("v0", DEV0, V0, DEVELOPMENT),
    ("v1", DEV1, V1, DEVELOPMENT),
    ("holdout", HOLD, V1, list(range(701, 711))),
]


def require(ok, what):
    if not ok:
        raise ValueError(f"Check failed for {what}")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def git_blob(checkout, revision, name):
    return subprocess.check_output(
        ["git", "--no-replace-objects", "-C", str(checkout), "cat-file",
         "blob", f"{revision}:{name}"]
    )


def policy(data, expected):
    require(digest(data) == expected, f"policy SHA-256 {expected}")
    # These exact two sources use math only. Never put the checkout on sys.path.
    mod = types.ModuleType("math_policy")
    exec(compile(data, f"<{expected[:12]}>", "exec"), mod.__dict__)
    require((mod.HZ, mod.PERIOD, mod.CYCLES) == (50, 50, 12), "policy clock")
    return [list(mod.pulses(step)) for step in range(601)]


def heading(frame):
    w, x, y, z = frame["quat"]
    return math.atan2(2 * (w * z + x * y), 1 - 2 * (z * z + y * y))


def tilt(frame):
    _, x, y, _ = frame["quat"]
    cosine = 1 - 2 * (x * x + y * y)
    return math.degrees(math.acos(max(-1, min(cosine, 1))))


def measures(frames):
    # All horizontal measurements share the yaw at the end of settling.
    start = heading(frames[0])
    turn = heading(frames[-1]) - start
    c, s = math.cos(start), math.sin(start)
    dx, dy = [frames[-1]["xyz"][i] - frames[0]["xyz"][i] for i in (0, 1)]
    forward = c * dx + s * dy
    lateral = c * dy - s * dx
    yaw = math.degrees(math.atan2(math.sin(turn), math.cos(turn)))
    highest_tilt = max(map(tilt, frames))
    lowest_base = min(r["xyz"][2] for r in frames)
    # The first and last cycles ramp the stride up and down.
    contacts = []
    for offset in range(50, 550, 50):
        cycle = [r["feet"] for r in frames[offset:offset + 50]]
        contacts.append([cycle.count("010101"), cycle.count("101010")])
    alternating = sum(a > 0 and b > 0 for a, b in contacts)
    ok = (
        forward >= 0.4 and abs(lateral) <= 0.08 and abs(yaw) <= 10
        and highest_tilt <= 20 and lowest_base >= 0.045 and alternating >= 9
    )
    return dict(
        forward_m=forward, left_m=lateral, yaw_deg=yaw, tilt_max_deg=highest_tilt,
        min_z_m=lowest_base, tripod_cycles=alternating,
        tripod_fraction=sum(map(sum, contacts)) / 500, contact_counts=contacts,
        max_joint_speed=max(abs(dq) for r in frames for dq in r["dq"]), passed=ok
    )


def speed_stats(frames):
    angle = heading(frames[0])
    c, s = math.cos(angle), math.sin(angle)
    v = [1000 * (r["v"][0] * c + r["v"][1] * s) for r in frames[50:550]]
    windows = [sum(v[i:i + 5]) / 5 for i in range(0, len(v), 5)]
    return min(windows), statistics.pstdev(windows)


def check_sources(checkout, archive):
    geometry = (checkout / "gazebo/geometry.sdf").read_bytes()
    current = (checkout / "policy.py").read_bytes()
    if archive:
        earlier = archive.read_bytes()
    else:
        head = subprocess.check_output(
            ["git", "-C", str(checkout), "rev-parse", "HEAD"], text=True
        ).strip()
        require(head == REV, "pinned checkout")
        earlier = git_blob(checkout, DEV0, "policy.py")
        for revision in (DEV1, HOLD, BOARD, REV):
            require(git_blob(checkout, revision, "policy.py") == current,
                    f"frozen policy at {revision}")
        for revision in (DEV0, DEV1, HOLD, REV):
            require(git_blob(checkout, revision, "gazebo/geometry.sdf") == geometry,
                    f"shared geometry at {revision}")
    return {V0: policy(earlier, V0), V1: policy(current, V1)}, geometry


def validate_files(checkout, entries):
    for name, fingerprint in entries.items():
        require(digest((checkout / name).read_bytes()) == fingerprint, name)


def inspect_sim(checkout, commands, geometry):
    evidence = checkout / "evidence"
    all_bytes = hashlib.sha256()
    stored = {}
    for group, _, _, seeds in GROUPS:
        folder = evidence / group
        for name in ["summary.json"] + [f"{seed}.json.gz" for seed in seeds]:
            data = (folder / name).read_bytes()
            all_bytes.update(data)
            stored[group, name] = data
    require(all_bytes.hexdigest() == SIM, "compressed trace and summary bytes")
    starts, rows = {}, []
    for group, revision, label, seeds in GROUPS:
        meta = json.loads(stored[group, "summary.json"])
        require(meta["commit"] == revision and meta["policy_sha256"] == label, group)
        require([r["seed"] for r in meta["results"]] == meta["seeds"] == seeds, group)
        require((meta["hz"], meta["period"], meta["cycles"]) == (50, 50, 12), group)
        # Git stores LF. The development runs hashed the same text with CRLF.
        source = geometry if group == "holdout" else geometry.replace(b"\n", b"\r\n")
        require(digest(source) == meta["geometry_sha256"], f"{group} geometry")
        if group == "holdout":
            validate_files(checkout, meta["files"])
        for result in meta["results"]:
            seed = result["seed"]
            item = json.loads(gzip.decompress(stored[group, f"{seed}.json.gz"]))
            require(item["seed"] == seed and item["settle"] == 50, f"{group}/{seed}")
            frames = item["frames"][50:]
            require(len(frames) == 651 and "cmd" not in frames[0], f"frames {seed}")
            initial = item["initial_pose"], item["initial_q"]
            if group == "v0":
                starts[seed] = initial
            if group == "v1":
                require(starts[seed] == initial, f"paired start {seed}")
            for k, r in enumerate(frames[1:], 1):
                require(r["tick"] == k and r["cmd"] == commands[label][min(k, 600)],
                        f"{group} seed {seed} tick {k}")
                require(abs(r["t"] - frames[k - 1]["t"] - 0.02) <= 1e-5, "time base")
            observed = measures(frames)
            require({"seed", *observed} == set(result), "metric names")
            for key, value in observed.items():
                recorded = result[key]
                match = (math.isclose(value, recorded, rel_tol=0, abs_tol=1e-10)
                         if isinstance(value, float) else value == recorded)
                require(match and item["summary"][key] == recorded, f"{seed} {key}")
            minimum, sd = speed_stats(frames)
            rows.append(dict(
                group=group, seed=seed, passed=int(observed["passed"]),
                forward_cm=100 * observed["forward_m"], left_cm=100 * observed["left_m"],
                yaw_deg=observed["yaw_deg"], min_speed_100ms_mm_s=minimum,
                sd_speed_100ms_mm_s=sd, tripod_pct=100 * observed["tripod_fraction"],
                alternating_cycles=observed["tripod_cycles"],
            ))
    return rows


def inspect_robot(checkout, commands):
    folder = checkout / "evidence/hardware"
    raw = (folder / "freeze.json").read_bytes()
    require(digest(raw) == FREEZE, "board manifest")
    freeze = json.loads(raw)
    validate_files(checkout, freeze["files"])
    require(freeze["commit"] == BOARD and freeze["sim_commit"] == HOLD, "versions")
    rng = random.Random(31122026)
    for i, trial in enumerate(freeze["starts"], 1):
        expected = [i] + [round(rng.uniform(-u, u), 1) for u in (5, 5, 8)]
        require(expected == [trial[k] for k in ("id", "x_cm", "y_cm", "yaw_deg")],
                "planned initial placements")
    files = sorted((folder / "recordings").glob("trial-*.jsonl"))
    require(len(files) == len(freeze["starts"]) == 10, "numbered logs")
    streams = [f.read_bytes() for f in files]
    require(digest(b"".join(streams)) == LOGS, "board log bytes")
    codes, delays, errors = set(), [], []
    count = 0
    for trial, data in zip(freeze["starts"], streams):
        records = [json.loads(line) for line in data.splitlines()]
        start, end = records[0], records[-1]
        require(len(records) == 653 and start["event"] == "arm"
                and start["mode"] == "trial" and end["event"] == "complete", "stream")
        require(start["release"] == freeze and start["trial"] == trial, "manifest")
        codes.add(start["code"])
        previous = -1
        for k, r in enumerate(records[1:-1]):
            kind, vector = ("cmd", commands[k]) if k <= 600 else ("hold", None)
            require((r["k"], r["event"], r["ticks"]) == (k, kind, vector),
                    f"board frame {k}")
            t = r["t"]
            require(k / 50 - 1e-6 <= t < k / 50 + 0.0121 and t - previous >= 0.00999,
                    "board timing")
            delays.append(1000 * (t - k / 50))
            count += len(vector or [])
            previous = t
        require(len(end["final"]) == 18, "final readout")
        errors.extend(abs(a - b) for a, b in zip(end["final"], commands[-1]))
    require(count == 108180 and len(codes) == 10 and max(errors) <= 20, "board totals")
    return dict(streams_complete=len(codes), joint_targets_matched=count,
                maximum_lateness_ms=round(max(delays), 6), maximum_final_error_ticks=max(errors),
                walking_success=None, scoring="unscored", physical_trials_rerun=False)


def summarize(rows, robot):
    group_results = {}
    for group, revision, _, _ in GROUPS:
        data = [r for r in rows if r["group"] == group]

        def average(key):
            return round(statistics.mean(r[key] for r in data), 6)

        group_results[group] = dict(
            revision=revision, passed=sum(r["passed"] for r in data), n=len(data),
            mean_forward_cm=average("forward_cm"),
            max_abs_lateral_cm=round(max(abs(r["left_cm"]) for r in data), 6),
            max_abs_yaw_deg=round(max(abs(r["yaw_deg"]) for r in data), 6),
            min_speed_100ms_mm_s=round(min(r["min_speed_100ms_mm_s"] for r in data), 6),
            mean_sd_speed_100ms_mm_s=average("sd_speed_100ms_mm_s"),
            mean_tripod_pct=average("tripod_pct")
        )
    return dict(upstream=REV, policy_sha256={"v0": V0, "v1": V1},
                gazebo_rerun=False, scored_from_records=group_results,
                simulation_joint_targets_matched=len(rows) * 650 * 18,
                board_revision=BOARD, hardware=robot,
                sha256={"simulation_bundle": SIM, "board_manifest": FREEZE, "board_logs": LOGS})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path, help="Clean pinned JetHexa-HL checkout")
    parser.add_argument("--baseline", type=Path, help="v0 policy.py for a Git-less snapshot")
    parser.add_argument("--out", type=Path, help="Write aggregate JSON and simulation seed CSV")
    args = parser.parse_args()
    if not sys.flags.isolated:
        parser.error("Use python3 -I -B check.py ... to isolate imports from the checkout")
    commands, geometry = check_sources(args.checkout, args.baseline)
    rows = inspect_sim(args.checkout, commands, geometry)
    robot = inspect_robot(args.checkout, commands[V1])
    summary = json.dumps(summarize(rows, robot), indent=2) + "\n"
    if args.out:
        if args.out.resolve().is_relative_to(args.checkout.resolve()):
            parser.error("Choose an output directory outside the upstream checkout")
        args.out.mkdir(exist_ok=True, parents=True)
        (args.out / "summary.json").write_text(summary, encoding="utf-8")
        with (args.out / "simulation.csv").open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
            writer.writeheader()
            for row in rows:
                writer.writerow({k: f"{v:.6f}" if isinstance(v, float) else v for k, v in row.items()})
    print(summary, end="")


if __name__ == "__main__":
    main()
