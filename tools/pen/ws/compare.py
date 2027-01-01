"""Join measured runs to the paired source rows by their full 64-bit seed."""
from argparse import ArgumentParser
from collections import Counter
import csv
import json
import math
from pathlib import Path
import statistics

from native import CHECKS, SEEDS, SAMPLES, publication

VERSIONS = ("ws", "base")
SPECIAL = 11937687497
LABELS = ("both", "new_only", "base_only", "neither")


def read(native, chrome):
    a, b, hosts, browsers = {}, {}, set(), set()
    for line in native.read_text().splitlines():
        r = json.loads(line)
        seed = r["seed"]
        assert seed in SEEDS and seed not in a
        hosts.add(tuple(r["version"]))
        a[seed] = {v: r[v] for v in VERSIONS}
    for line in chrome.read_text().splitlines():
        r = json.loads(line)
        seed, key = r["seed"], r["variant"]
        assert key in VERSIONS and seed in SEEDS and key not in b.setdefault(seed, {})
        assert r["direct"] and r["steps"] == 12000
        browsers.add((r["chrome"], r["version"], r["fused"]))
        b[seed][key] = r
    assert len(hosts) == len(browsers) == 1
    return a, b, list(hosts.pop()), list(browsers.pop())


def result(row):
    # Secondary pass always requires an official pass.
    return bool(row["passed"] and row["audit"]["passed"])


def category(pair):
    return (
        "both" if pair["ws"]["passed"] and pair["base"]["passed"] else
        "new_only" if pair["ws"]["passed"] else "base_only" if pair["base"]["passed"] else "neither")


def counts(data, keys):
    pairs = Counter(category(data[s]) for s in data)
    summary = {"pairs": {k: pairs[k] for k in LABELS}}
    if set(keys) == set(VERSIONS):
        joint = Counter(category({k: {"passed": result(pair[k])} for k in VERSIONS})
                        for pair in data.values())
        summary["jointPairs"] = {k: joint[k] for k in LABELS}
        plans = [r["ws"]["plan"] for r in data.values()]
        summary["openings"] = dict(distinct=len({p["group"] for p in plans}),
                                   recenter=sum(p["adjust"] == "RECENTER" for p in plans),
                                   transfer=sum(p["adjust"] == "TRANSFER" for p in plans),
                                   delayed=sum(p["timed"] for p in plans))
    for v in VERSIONS:
        formal = [s for s in data if data[s][v]["passed"]]
        out = {"formal": len(formal)}
        if v in keys:
            lost = sorted(s for s in formal if not result(data[s][v]))
            out["joint"] = len(formal) - len(lost)
            out["lost"] = lost
        if "floor" in data[next(iter(data))][v]:
            out["floor"] = sum(data[s][v]["floor"] is not None for s in data)
        summary[v] = out
    return summary


def peak(pairs):
    n, x = max(pairs, key=lambda p: p[1])
    return {"seed": n, "max": x}


def compare(data, other, seeds, v, fresh):
    a = {s: data[s][v] for s in seeds}
    b = {s: other[s][v] for s in seeds}
    out = {}
    out["formalDisagree"] = [s for s in seeds if a[s]["passed"] != b[s]["passed"]]
    out["formalGains"] = [s for s in seeds if a[s]["passed"] and not b[s]["passed"]]
    out["formalLosses"] = [s for s in seeds if not a[s]["passed"] and b[s]["passed"]]
    out["turnDifference"] = peak([(s, abs(a[s]["turns"] - b[s]["turns"])) for s in seeds])
    if v == "ws" or fresh:
        out["jointDisagree"] = [s for s in seeds if result(a[s]) != result(b[s])]
        shared = [s for s in seeds if a[s]["passed"] and b[s]["passed"]]
        out["bothFormalPass"] = len(shared)
        if shared:
            for key in ("verified_turns", "final_5s_sweep", "signed_sweep", "total_travel"):
                out[key] = peak([(s, abs(a[s]["audit"][key] - b[s]["audit"][key])) for s in shared])
            out["verifiedCountDisagree"] = [
                s for s in shared if a[s]["audit"]["verified_turns"] != b[s]["audit"]["verified_turns"]]
            out["windowDifference"] = peak([(s, max_abs(a[s]["audit"]["windows_5s"],
                                                     b[s]["audit"]["windows_5s"])) for s in shared])
    if not fresh:
        return out
    out["releaseExact"] = sum(a[s]["release"] == b[s]["release"] for s in seeds)
    assert out["releaseExact"] == len(seeds)
    out["eyeDifference"] = peak([(s, max_abs(a[s]["eye"], b[s]["eye"])) for s in seeds])
    out["targetsDisagree"] = [s for s in seeds if a[s]["commands"] != b[s]["commands"]]
    out["targetAngles"] = len(seeds) * (3000 if v == "ws" else 48) * 22
    out["contactDisagree"] = [s for s in seeds if a[s]["touched"] != b[s]["touched"]]
    out["floorDisagree"] = [s for s in seeds if (a[s]["floor"] is None) != (b[s]["floor"] is None)]
    out["floorStepDisagree"] = [s for s in seeds if a[s]["floor"] != b[s]["floor"]]
    if v == "ws":
        out["float32EyeDisagree"] = [s for s in seeds if a[s]["input"] != b[s]["input"]]
        out["decisionDisagree"] = {k: [s for s in seeds if a[s]["plan"][k] != b[s]["plan"][k]]
                                  for k in ("group", "threshold", "adjust", "flight", "stage", "signs", "timed")}
        out["planDifference"] = {k: peak([(s, max_abs(a[s]["plan"][k], b[s]["plan"][k]))
                                          for s in seeds]) for k in ("angle", "center", "features", "offset")}
    else:
        out["phaseDisagree"] = [s for s in seeds if a[s]["phase"] != b[s]["phase"]]
    out["samplesBeforeFloor"] = positions(a, b, seeds)
    return out


def max_abs(a, b):
    if isinstance(a, list):
        return max(abs(u - v) for u, v in zip(a, b, strict=True))
    return abs(a - b)


def axis(q):
    w, x, y, z = q[3:]
    return [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)]


def positions(a, b, seeds):
    report = {}
    for k in SAMPLES:
        center, angle = [], []
        for s in seeds:
            if k >= min(a[s]["floor"] or 12001, b[s]["floor"] or 12001):
                continue
            p, q = a[s]["samples"][str(k)], b[s]["samples"][str(k)]
            center.append((s, math.dist(p[:3], q[:3]) * 1e3))
            chord = math.dist(axis(p), axis(q))
            angle.append((s, math.degrees(2 * math.asin(min(1, .5 * chord)))))
        if center:
            report[k] = {"pairs": len(center), "centerMM": peak(center), "axisDegrees": peak(angle),
                         "medianCenterMM": statistics.median(x for _, x in center)}
    return report


def snapshot(r):
    return dict(turns=r["turns"], passed=r["passed"], **{k: r.get("audit", {}).get(k) for k in
           ["verified_turns", "final_5s_sweep", "continuous_turns", "windows_5s"]})


def csv_file(file, rows):
    with file.open("w", newline="") as fp:
        w = csv.DictWriter(fp, fieldnames=rows[0], lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def write(output, seeds, records, native, browser):
    rows, groups = [], []
    for s in seeds:
        r = dict(seed=s, publication=category(records[s]), native=category(native[s]),
                 chrome=category(browser[s]))
        for name, source in (("pub", records), ("cpu", native), ("web", browser)):
            for v in VERSIONS:
                x = source[s][v]
                a = x.get("audit", {})
                key = name + "_" + v + "_"
                r[key + "pass"] = int(x["passed"])
                r[key + "turns"] = x["turns"]
                if name != "pub" or v == "ws":
                    r[key + "verified"] = a.get("verified_turns", "")
                    r[key + "last5"] = a.get("final_5s_sweep", "")
                    r[key + "joint"] = int(result(x))
                if name == "pub":
                    continue
                r[key + "floor_step"] = x["floor"] or ""
                if v == "ws":
                    plan = x["plan"]
                    for field in ("group", "angle", "flight", "offset", "adjust"):
                        r[key + field] = plan[field]
                else:
                    r[key + "phase"] = x["phase"]
                r[key + "sha256"] = x["commands"]
        rows.append(r)
    for group in range(36):
        r = dict(group=group)
        for name, source in (("cpu", native), ("web", browser)):
            pool = [source[s] for s in seeds if source[s]["ws"]["plan"]["group"] == group]
            r[name + "_drops"] = len(pool)
            for cond in ("RECENTER", "TRANSFER"):
                r[name + "_" + cond] = sum(a["ws"]["plan"]["adjust"] == cond for a in pool)
            r[name + "_delayed"] = sum(a["ws"]["plan"]["timed"] for a in pool)
            for v in VERSIONS:
                r[name + "_" + v] = sum(a[v]["passed"] for a in pool)
                r[name + "_" + v + "_joint"] = sum(result(a[v]) for a in pool)
        groups.append(r)
    csv_file(output / "pairs.csv", rows)
    csv_file(output / "groups.csv", groups)


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("release", type=Path)
    p.add_argument("native", type=Path)
    p.add_argument("chrome", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--partial", action="store_true")
    args = p.parse_args()
    full = publication(args.release)
    a, b, system, build = read(args.native, args.chrome)
    seeds = sorted(s for s in a if s in b and set(b[s]) == set(VERSIONS))
    assert seeds and (args.partial or seeds == list(SEEDS))
    for source in (a, b):
        for s in seeds:
            r = source[s]
            assert r["ws"]["eye"] == r["base"]["eye"]
            assert r["ws"]["release"] == r["base"]["release"]
            for key in VERSIONS:
                assert r[key]["passed"] == ("audit" in r[key])
    original, native, web = ({s: data[s] for s in seeds} for data in (full, a, b))
    out = dict(
        release="2095b8177ff00eb85df38405d7b30a46fb469317",
        upstream="0a8b3111993b4d71584fcee4a73641dab42c0d54", hashes=CHECKS,
        pairs=len(seeds), sourceFormalAndNewAudit=counts(original, ["ws"]),
        nativeEnvironment=system, native=counts(native, VERSIONS),
        chromeEnvironment=build, chrome=counts(web, VERSIONS),
        nativeVsSource={}, chromeVsSource={}, nativeVsChrome={},
        maxWindowStripError=max(b[s][v].get("stripError", 0) for s in seeds for v in VERSIONS),
        directCommandChecks=sum(b[s][v]["direct"] for s in seeds for v in VERSIONS),
        chromeCallTotals={v: dict(sum((Counter(b[s][v]["counters"]) for s in seeds), Counter()))
                          for v in VERSIONS},
        samples=SAMPLES)
    for v in VERSIONS:
        out["nativeVsSource"][v] = compare(native, original, seeds, v, False)
        out["chromeVsSource"][v] = compare(web, original, seeds, v, False)
        out["nativeVsChrome"][v] = compare(native, web, seeds, v, True)
    if SPECIAL in seeds:
        out["seed" + str(SPECIAL)] = {name: {v: snapshot(data[SPECIAL][v]) for v in VERSIONS}
            for name, data in [("publication", original), ("native", native), ("chrome", web)]}
    args.output.mkdir(parents=True, exist_ok=True)
    write(args.output, seeds, original, native, web)
    (args.output / "results.json").write_text(json.dumps(out, indent=2, allow_nan=False) + "\n")
    print(json.dumps({k: out[k] for k in ("pairs", "sourceFormalAndNewAudit", "native", "chrome")},
                     indent=2))


if __name__ == "__main__":
    main()
