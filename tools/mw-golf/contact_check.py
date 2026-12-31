"""Recheck the measured contact signal on four starts per MT1 task.

This runs fresh, independent native episodes. Compare against contacts.json
written by compare.mjs. Only the small aggregated contacts.csv is distributed.
"""
import argparse
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
import warnings

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from native import gym, np, PINS, read

BODIES = {"hand", "leftclaw", "rightclaw", "leftpad", "rightpad", "right_hand"}
TARGET = {
    "mw-door-open": "door_link", "mw-button-press-topdown": "button", "mw-peg-insert-side": "peg",
    "mw-drawer-open": "drawer_link", "mw-drawer-close": "drawer_link",
    "mw-window-open": "windowb_a", "mw-window-close": "windowb_a"
}


def manifold(model, data, target):
    active = {}
    for c in data.contact:
        a, b = map(int, c.geom)
        x, y = [model.body(int(model.geom_bodyid[i])).name for i in (a, b)]
        if x == target and y in BODIES:
            part = b
        elif y == target and x in BODIES:
            part = a
        else:
            continue
        # The selected XML uses zero gap and a positive contact margin on
        # some jaw parts. Confirm the constraint really was instantiated.
        assert c.efc_address >= 0 and c.dist <= c.includemargin
        active[part] = min(active.get(part, float("inf")), float(c.dist))
    return [[i, active[i]] for i in sorted(active)]


def check(task, seed, program, folder, chrome):
    scope = {}
    exec(compile(program, task + ".py", "exec"), scope)
    reference = json.loads((folder / f"{seed}.json").read_text())
    data = gzip.decompress((folder / f"{seed}.gz").read_bytes())
    assert sha256(data).hexdigest() == reference["sha"]
    expected = np.frombuffer(data, dtype="<f8")[:-39].reshape(reference["result"]["steps"], -1)
    env = gym.make("Meta-World/MT1", env_name=task[3:] + "-v3", seed=seed)
    native = []
    try:
        o, _ = env.reset(seed=seed)
        m, d = env.unwrapped.model, env.unwrapped.data
        assert not m.geom_gap.any() and m.geom_margin.max() == .001
        ids = {i: m.body(int(b)).name for i, b in enumerate(m.geom_bodyid)}
        for i in range(500):
            assert np.array_equal(o, expected[i, :39])
            raw = scope["play"](o)
            action = np.clip(np.asarray(raw, np.float32), -1, 1)
            o, _, term, trunc, info = env.step(action)
            assert np.array_equal(d.qpos, expected[i, 48:])
            native.append(manifold(m, d, TARGET.get(task, "obj")))
            if info["success"] >= 1 or term or trunc:
                break
        assert len(native) == reference["result"]["steps"]
    finally:
        env.close()
    record = {"task": task, "seed": seed, "shared": min(len(chrome), len(native))}
    for key, frames in (("native", native), ("chrome", chrome)):
        first = next((i for i, pairs in enumerate(frames, 1) if pairs), -1)
        record[key + "_first"] = first
        if first < 0:
            record[key + "_body"] = ""
            record[key + "_geom"] = -1
            record[key + "_distance_mm"] = ""
        else:
            geom, distance = frames[first-1][0]
            assert ids[geom] in BODIES
            record[key + "_body"] = ids[geom]
            record[key + "_geom"] = geom
            record[key + "_distance_mm"] = round(distance*1000, 9)
    same_ids, same_contact, largest = 0, 0, 0.0
    for ref, live in zip(native, chrome):
        assert all(ids[i] in BODIES for i, _ in live)
        same_contact += bool(ref) == bool(live)
        a, b = dict(ref), dict(live)
        same_ids += a.keys() == b.keys()
        for geom in a.keys() & b.keys():
            largest = max(largest, abs(a[geom] - b[geom]))
    record.update(same_contact=same_contact, same_geoms=same_ids, max_shared_distance_mm=round(largest*1000, 9))
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("records", type=Path)
    parser.add_argument("browser", type=Path)
    parser.add_argument("--pins", type=Path, default=PINS)
    args = parser.parse_args()
    warnings.filterwarnings("ignore", category=UserWarning, module="gymnasium.utils.passive_env_checker")
    programs, _, _ = read(args.checkout, args.pins)
    browser = json.loads((args.browser / "contacts.json").read_text())
    assert set(programs) == set(browser)
    with (args.browser / "results.csv").open(newline="") as stream:
        trials = {(r["task"], int(r["seed"])): r for r in csv.DictReader(stream)}
    records = []
    for task, program in programs.items():
        for seed in (300000, 300020, 300095, 300499):
            frames = browser[task][str(seed)]
            row = check(task, seed, program, args.records / task, frames)
            trial = trials[task, seed]
            assert row["chrome_first"] == int(trial["first_contact"])
            assert row["chrome_geom"] == int(trial["first_geom"])
            assert len(frames) == int(trial["chrome_steps"])
            records.append(row)
        print(task, "4 checks")
    with (args.browser / "contacts.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(records[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(records)
    print("First decision matched", sum(x["native_first"] == x["chrome_first"] for x in records), "of", len(records))
    print({k: sum(r[k] for r in records) for k in ("shared", "same_contact", "same_geoms")})


if __name__ == "__main__":
    main()
