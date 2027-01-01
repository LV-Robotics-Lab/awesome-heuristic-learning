"""Run the author's seven.py and catch_check.py, optionally hour_compare.py.

Input directories stay read-only. Run the functions serially in a new workspace.
The hour evaluator checks 60-second scores with a 1e-8 tolerance, so each native
long trial must check the new 60-second score from the same machine.
"""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import json
import os
import sys
from time import monotonic

from pins import capture, monitor, stage, verify, version

SEEDS = range(1034200, 1034328)
FOCUS = [1034312, 1034281, 1034241, 1034228, 1034200, 1034202, 1034242, 1034218, 1034327]


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("conan", type=Path)
    p.add_argument("unitree", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--seeds", nargs="+", type=int, choices=SEEDS, metavar="SEED")
    p.add_argument("--hour", action="store_true", help="requires the corresponding minute rows first")
    args = p.parse_args()
    src, out = args.conan.resolve(), args.output.resolve()
    info = version()
    verify("conan", src)
    stage(out, args.unitree.resolve())
    os.chdir(out)
    sys.path.insert(0, str(src))
    import paired
    import catch_check
    import seven
    import hour_compare

    paired.verify(Path("unitree"))
    minute = out / "minute.jsonl"
    hours = out / "hours.jsonl"
    report = hours if args.hour else minute

    def read(path):
        data = {}
        if path.exists():
            for line in path.read_text().splitlines():
                r = json.loads(line)
                assert r["version"] == info
                assert r["seed"] not in data
                data[r["seed"]] = r
        return data

    done = read(report)
    known = read(minute)
    start = monotonic()
    seeds = args.seeds or list(dict.fromkeys(FOCUS + list(SEEDS)))
    with report.open("a") as f:
        for seed in seeds:
            if seed in done:
                continue
            runs, poses = {}, []

            def measured(v):
                q = capture(v)
                if not args.hour:
                    phase = int(check["phase"])
                    n = (500 + (42 - phase - 500) % 48) * 4
                    q["prefix"] = sha256(v["trajectory"][:n+1].tobytes()).hexdigest()
                poses.append(q)

            if not args.hour:
                check = catch_check.score(seed)
                with monitor(Path("unitree/eval.py").resolve(), measured):
                    stats = seven.run(seed)
                assert len(stats) == len(poses) == 4
                for data, q in zip(stats, poses):
                    k = data["mode"]
                    assert data["phase"] == check["phase"]
                    assert q["floor"] == (round(data["floor_s"]*200) if data["floor_s"] else None)
                    assert q["steps"] == 12000
                    if k in ("normal", "replace7_late"):
                        assert q["prefix"] == check["prefix_sha"]
                    runs[k] = dict(stats=data, **q)
            else:
                previous = known[seed]
                check = previous["check"]
                for n, k in [(7, "replace7_late"), (8, "normal")]:
                    ref = previous["runs"][k]["stats"]
                    with monitor(Path("unitree/eval.py").resolve(), measured):
                        data = hour_compare.measure((seed, n, {a: str(b) for a, b in ref.items()}))
                    q = poses[-1]
                    assert data["prefix_sha"] == check["prefix_sha"]
                    assert q["steps"] == (12000 if ref["floor_s"] else 720000+round(check["cut_s"]*200))
                    runs[k] = dict(stats=data, **q)
            entry = dict(seed=seed, version=info, check=check, runs=runs)
            f.write(json.dumps(entry, allow_nan=False, separators=(",", ":")) + "\n")
            f.flush()
            done[seed] = entry
            key = "active_hour" if args.hour else "passed"
            print(len(done), seed, *[q["stats"][key] for q in runs.values()],
                  f"{monotonic()-start:.2f}s", flush=True)


if __name__ == "__main__":
    main()
