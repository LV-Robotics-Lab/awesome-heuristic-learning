"""Compare independent runs with PenRehearsal's frozen public and extra CSVs."""
from argparse import ArgumentParser
from collections import Counter
import csv
import json
from pathlib import Path

import numpy as np

from native import SEEDS, verify


def rows(path):
    for line in path.read_text().splitlines():
        yield json.loads(line)


def counts(items):
    return dict(sorted(Counter(items).items()))


def max_error(a, b):
    return float(np.max(np.abs(np.asarray(a) - b)))


def pair(pairs):
    wins = [seed for seed, a, b in pairs if b and not a]
    losses = [seed for seed, a, b in pairs if a and not b]
    return {
        "original": sum(int(a) for _, a, _ in pairs),
        "rehearsal": sum(int(b) for _, _, b in pairs),
        "rescues": wins,
        "losses": losses,
    }


def inspect(group, native, chrome):
    def entry(seed, kind, browser):
        return chrome[(kind, seed)] if browser else native[seed][kind]

    result = {"n": len(group)}
    result["published"] = pair([
        (seed, *(native[seed]["published"][k][0] for k in ("base", "ours")))
        for seed in group
    ])
    for browser in [False, True]:
        a = "chrome" if browser else "native"
        q = [entry(s, "ours", browser) for s in group]
        result[a] = pair([(s, *(entry(s, k, browser)["passed"] for k in ("base", "ours"))) for s in group])
        result[a].update({
            "phaseHistogram": counts(r["phase"] for r in q),
            "candidateHistogram": counts(r["choice"] for r in q),
            "tests": sum(r["count"] for r in q),
            "trialTicks": sum(test[1] for r in q for test in r["tests"]),
            "trialVerdicts": counts(test[0] for r in q for test in r["tests"]),
            "perfectButDropped": [
                s for s, r in zip(group, q)
                if not r["passed"] and all(x[0] == "ok" for x in r["tests"][-7:])
            ],
        })
    for kind in ["base", "ours"]:
        stats = result[kind] = {}
        pairs = [(s, native[s][kind], chrome[(kind, s)]) for s in group]
        for s, n, c in pairs:
            assert n["release"] == c["release"], f"Different release at {s}"
            assert n["shape"] == c["shape"] and n["intro"] == c["intro"]
            assert c["counters"]["reads"] == 1 and c["steps"] == 12000
            assert c["eye"] == chrome[("base", s)]["eye"]
        stats["nativeReasons"] = counts(n["reason"] for _, n, _ in pairs)
        stats["browserReasons"] = counts(c["reason"] for _, _, c in pairs)
        stats["nativeVsPublishedVerdict"] = [
            s for s, n, _ in pairs if n["passed"] != native[s]["published"][kind][0]
        ]
        stats["nativeVsPublishedMaxTurns"] = max(
            abs(n["turns"] - native[s]["published"][kind][1]) for s, n, _ in pairs
        )
        stats["browserVsPublishedVerdict"] = [
            s for s, _, c in pairs if c["passed"] != native[s]["published"][kind][0]
        ]
        stats["nativeVsBrowser"] = {key: [s for s, n, c in pairs if n[key] != c[key]]
                                    for key in ("phase", "commands", "passed", "floor", "reason")}
        stats["maxSensorError"] = max(max_error(n["eye"], c["eye"]) for _, n, c in pairs)
        stats["totalTargets"] = sum(n["shape"][0] * 22 for _, n, _ in pairs)
        stats["turnsMaxAbs"] = max(abs(n["turns"] - c["turns"]) for _, n, c in pairs)
        stats["turnsExact"] = sum(n["turns"] == c["turns"] for _, n, c in pairs)
        stats["turnsDifferentAt2dp"] = [
            s for s, n, c in pairs if round(n["turns"], 2) != round(c["turns"], 2)
        ]
        deltas = []
        for s, n, c in pairs:
            for tick, row in n["samples"].items():
                if c["floor"] and int(tick) >= c["floor"]:
                    continue
                obs = np.asarray(c["samples"][tick])
                delta = float(np.linalg.norm(obs[:3] - row[:3]))
                quat = min(float(np.linalg.norm(obs[3:] + sign * np.array(row[3:]))) for sign in (-1, 1))
                v, w = axis(obs), axis(row)
                angle = float(np.degrees(np.arctan2(np.linalg.norm(np.cross(v, w)), np.dot(v, w))))
                deltas.append((s, int(tick), delta, quat, angle))
        stats["samplesBeforeFloor"] = len(deltas)
        for i, key in enumerate(("largestCenterDistance_m", "largestQuaternionChord",
                                 "largestShaftAngle_deg"), 2):
            record = max(deltas, key=lambda r: r[i])
            stats[key] = [record[0], record[1], record[i]]
        stats["maxTurnsSeed"] = max(pairs, key=lambda x: abs(x[1]["turns"] - x[2]["turns"]))[0]
        if kind == "ours":
            stats["maxGuessError"] = max(max_error(n["cases"], c["cases"]) for _, n, c in pairs)
            stats["nativeVsBrowser"].update({key: [s for s, n, c in pairs if n[key] != c[key]]
                                             for key in ("choice", "count", "h")})
            stats["trialFailureDifferences"] = [
                s for s, n, c in pairs if [t[:2] for t in n["tests"]] != [t[:2] for t in c["tests"]]
            ]
            stats["largestTrialSumDifference"] = 0.
            stats["largestTrialXYZDifference"] = 0.
            for s, n, c in pairs:
                i = 0
                # After a different prune or decision, the next ordinal may
                # refer to a different candidate, so stop pairing at that fork.
                for a, b in zip(n["tests"], c["tests"]):
                    if a[:2] != b[:2]:
                        break
                    i += 1
                    if abs(a[2] - b[2]) > stats["largestTrialSumDifference"]:
                        stats["trialSumLocation"] = [s, i, a[0], a[2], b[2]]
                    if max_error(a[3:], b[3:]) > stats["largestTrialXYZDifference"]:
                        stats["trialXYZLocation"] = [s, i, a[0], a[3:], b[3:]]
                    stats["largestTrialSumDifference"] = max(
                        stats["largestTrialSumDifference"], abs(a[2] - b[2]))
                    stats["largestTrialXYZDifference"] = max(
                        stats["largestTrialXYZDifference"], max_error(a[3:], b[3:]))
    return result


def split_tests(row):
    """Recover candidate boundaries from the recorded test return sequence.

    Reject any sequence that does not fit the policy's pruning rule or its
    actual recorded return. This check never dispatches another trial.
    """
    tested = []
    best = 8
    winner = None
    idx = 0
    for candidate in range(11):
        group = []
        misses = 0
        for _ in range(7):
            test = row["tests"][idx]
            idx += 1
            group.append(test)
            misses += test[0] != "ok"
            if misses >= best:
                break
        tested.append(group)
        if misses < best:
            winner, best = candidate, misses
        if best == 0:
            break
    assert winner == row["choice"] and idx == row["count"] == len(row["tests"])
    return tested


def trial_table(dest, seeds, native, chrome, examples):
    reports = {}
    with dest.open("w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["seed", "candidate"] + [f"{run}_{i + 1}" for run in ("native", "web") for i in range(7)])
        for seed in seeds:
            records = [native[seed]["ours"], chrome["ours", seed]]
            groups = [split_tests(row) for row in records]
            if str(seed) in examples:
                # Compare only the cells actually visited. The published
                # illustrations also show trials after a perfect candidate.
                example = examples[str(seed)]
                report = reports[str(seed)] = {}
                for label, row, case in zip(("native", "chrome"), records, groups):
                    cells = sum((t[0] == "ok") == example["outcomes"][i][j]
                                for i, group in enumerate(case) for j, t in enumerate(group))
                    report[label] = {"matches": cells, "tested": row["count"],
                                     "countMatches": row["count"] == example["short_simulations"],
                                     "choiceMatches": row["choice"] == example["chosen"]}
            for i in range(max(map(len, groups))):
                fields = [seed, i]
                for case in groups:
                    group = case[i] if i < len(case) else []
                    fields.extend(t[0] + " " + str(t[1]) for t in group)
                    fields.extend([""] * (7 - len(group)))
                w.writerow(fields)
    return reports


def verify_counts(tag, group, result, release):
    from math import comb
    file = release / "report.json"
    verify(file, "6f0285fef4ffc438ff5e4d717f1e1313a6ad1ecd782591aa9b1eed5c90bd2b38")
    report = json.loads(file.read_text())[tag]
    assert report["n"] == result["n"] == len(group)
    pair = result["published"]
    assert report["original"] == pair["original"] and report["challenger"] == pair["rehearsal"]
    assert report["rescued_seeds"] == pair["rescues"] and report["lost_seeds"] == pair["losses"]
    w, l = len(pair["rescues"]), len(pair["losses"])
    n = w + l
    p = min(1., 2 * sum(comb(n, i) for i in range(min(w, l) + 1)) / 2**n)
    assert p == report["p_exact_two_sided"]
    pair["twoSidedPairedSignTest"] = p


def phase_table(dest, seeds, native, chrome):
    """Pair by native labels, keeping a browser disagreement in its original group."""
    reasons = ["ok", "drop", "spin", "y", "x", "z"]
    with dest.open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        fields = ["subset", "grouped_by", "id", "n", "other_web_label"]
        for runtime in ("native", "web"):
            fields.extend([runtime + "_" + col for col in
                           ("base_pass", "base_floor", "plan_pass", "plan_floor",
                            "rescues", "losses", "tests", *reasons)])
        writer.writerow(fields)
        for name, key, n in (("start", "phase", 48), ("candidate", "choice", 11)):
            for subset in ("public", "extra"):
                group = [s for s in seeds if (s >= 845230) == (subset == "public")]
                if not group:
                    continue
                for i in range(n):
                    matches = [s for s in group if native[s]["ours"][key] == i]
                    other = sum(chrome["ours", s][key] != i for s in matches)
                    row = [subset, name, i, len(matches), other]
                    for wasm in (False, True):
                        old = [(chrome["base", s] if wasm else native[s]["base"]) for s in matches]
                        new = [(chrome["ours", s] if wasm else native[s]["ours"]) for s in matches]
                        for runs in (old, new):
                            row.extend(sum(r["reason"] == why for r in runs) for why in ("pass", "floor"))
                        row.extend([sum(not o["passed"] and a["passed"] for o, a in zip(old, new)),
                                    sum(o["passed"] and not a["passed"] for o, a in zip(old, new))])
                        tests = Counter(t[0] for a in new for t in a["tests"])
                        assert not set(tests).difference(reasons)
                        row.extend([sum(tests.values()), *(tests[k] for k in reasons)])
                    writer.writerow(row)


def axis(q):
    w, x, y, z = q[3:]
    return np.asarray([1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)])


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("native", type=Path)
    p.add_argument("browser", type=Path)
    p.add_argument("out", type=Path)
    p.add_argument("--partial", action="store_true")
    p.add_argument("--release", type=Path, help="compare executed trials with examples.json and check report.json")
    args = p.parse_args()
    raw = list(rows(args.native))
    web = list(rows(args.browser))
    source = {row["seed"]: row for row in raw}
    chrome = {(row["variant"], row["seed"]): row for row in web}
    assert len(raw) == len(source) and len(web) == len(chrome), "Duplicate results"
    seeds = [s for s in SEEDS if s in source and all((k, s) in chrome for k in ["base", "ours"])]
    assert args.partial or (seeds == SEEDS and len(chrome) == 768)
    assert seeds
    assert len({tuple(r["version"]) for r in raw}) == 1
    assert len({(r["chrome"], r["version"], r["fused"]) for r in web}) == 1
    result = {
        "release": "6616530a650d6fbe1a734e5c7d988b2031fe4b55",
        "challenge": "bbf62bc062c414a93d293769867ca0a9adfae2ae",
        "native": raw[0]["version"], "browser": web[0]["chrome"],
        "pythonWasm": web[0]["version"], "fused": web[0]["fused"],
        "clock": "50 Hz x 60 s, 4 x 5 ms per command",
        "sampleClock": "4,40,80,208,312,400,2000,12000 before first floor on either side",
        "sampleTuple": ["seed", "physics step", "distance"],
        "releases": len(seeds)
    }
    for tag, part in (("public", [s for s in seeds if s >= 845230]), ("extra", [s for s in seeds if s < 845230])):
        if not part:
            continue
        g = result[tag] = inspect(part, source, chrome)
        if args.release and not args.partial:
            verify_counts(tag, part, g, args.release)
        print(tag, len(part), [(k, g[k]["original"], g[k]["rehearsal"]) for k in ("published", "native", "chrome")])
    args.out.mkdir(parents=True, exist_ok=True)
    examples = {}
    if args.release:
        file = args.release / "examples.json"
        verify(file, "f9180224fc9d59896ac2fac8b50240b388a7b1fe80ecd8d1f893ef10340631ca")
        examples = json.loads(file.read_text())
    matches = trial_table(args.out / "trials.csv", seeds, source, chrome, examples)
    if matches:
        result["examples"] = matches
    (args.out / "results.json").write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    phase_table(args.out / "phase.csv", seeds, source, chrome)
    with (args.out / "pairs.csv").open("w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["seed", "policy", "author_ok", "author_turns", "native_phase", "web_phase",
                    "native_choice", "web_choice", "native_trials", "web_trials", "same_attempts",
                    "same_commands", "native_result", "web_result", "native_turns", "web_turns",
                    "native_floor_step", "web_floor_step"])
        for seed in seeds:
            for kind in ("base", "ours"):
                n, c = source[seed][kind], chrome[(kind, seed)]
                equal = [t[:2] for t in n["tests"]] == [t[:2] for t in c["tests"]]
                w.writerow([seed, kind, *source[seed]["published"][kind], n["phase"], c["phase"],
                            n.get("choice"), c.get("choice"), n.get("count", 0), c["count"], int(equal),
                            int(n["commands"] == c["commands"]), n["reason"], c["reason"], n["turns"],
                            c["turns"], n["floor"], c["floor"]])


if __name__ == "__main__":
    main()
