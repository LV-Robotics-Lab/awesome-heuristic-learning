"""Observe real returns from the unmodified portable runner and challenge evaluator."""
from argparse import ArgumentParser
from hashlib import sha256
import importlib
import json
from pathlib import Path
import platform
import sys
import time

import mujoco
import numpy as np

FIRST = 11937686784
SEEDS = range(FIRST, FIRST + 1024)
SAMPLES = [4, 56, 80, 144, 224, 288, 400, 1000, 2000, 6000, 11000, 12000]
CHECKS = {
    "policy.py": "b1965ecdcb91fd657cf999106c58034770358d9d548a93424d4c849f4e260c2d",
    "evaluate.py": "aeb36431d348caae87477a42eea92041581edccaeb0283502e05c27be527cd8d",
    "motion_oracle.py": "890fc9a8efd994de7a630c39385edc22c754c6aaed591ed8b029f7cb212c84ea",
    "upstream/eval.py": "9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205",
    "upstream/365b.py": "03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b",
    "upstream/scene.npz": "04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc",
    "results/genuine-motion.json": "6e26bfd40fce563382afb4b1d0e5940d0d3cfcba616df527ffbe02fb358fb7b4",
    "results/holdout-b1965ecdcb91fd65/trials.jsonl":
        "a8000efaa47f59ff893c70a4bd865a4e27a3efc918c40e1464eb663fdfc9dbf2",
    "results/paired-reference-b1965ecdcb91fd65/trials.jsonl":
        "102a6b1669694891a7b245a42390124a69fad8e80a657b682d70541a57621a73",
}


def publication(root):
    for filename, expected in CHECKS.items():
        if sha256((root / filename).read_bytes()).hexdigest() != expected:
            raise ValueError("Unexpected input " + filename)
    records = {s: {} for s in SEEDS}
    for key, kind in [("ws", "holdout"), ("base", "paired-reference")]:
        source = root / "results" / (kind + "-b1965ecdcb91fd65") / "trials.jsonl"
        for line in source.read_text().splitlines():
            r = json.loads(line)
            slot = records[r["seed"]]
            assert key not in slot
            slot[key] = {"passed": r["passed"], "turns": r["effective_turns"]}
    assert all(len(r) == 2 for r in records.values())
    diagnostics = json.loads((root / "results/genuine-motion.json").read_text())
    for d in diagnostics["details"]:
        s = records[d["seed"]]["ws"]
        assert s["passed"] and "audit" not in s and abs(s["turns"] - d["formal_turns"]) < 1e-7
        d["passed"] = d["genuine_proxy_pass"]
        s["audit"] = d
    assert all(r["ws"]["passed"] == ("audit" in r["ws"]) for r in records.values())
    return records


def probe(driver, root, seed, base):
    seen = {}
    monitor = sys.monitoring
    tool = monitor.PROFILER_ID

    def returned(code, offset, result):
        if code.co_name == "plan" and code.co_filename == str(root / "policy.py"):
            f = sys._getframe(1).f_locals
            seen["input"] = f["eye_batch"][0].tolist()
            seen["plan"] = dict(
                group=int(f["group"][0]), angle=float(f["angle"][0]),
                center=[float(f[k][0]) for k in ("x", "y", "height")],
                signs=float(f["sign"][0]), flight=int(f["flight"][0]),
                timed=bool(f["selected"][0]), stage=f["stage"][0].tolist(),
                features=f["features"][0].tolist(), offset=float(f["offset"][0]),
                threshold=int(f["threshold"][0]),
                adjust=("RECENTER" if f["offset"][0] > f["threshold"][0] else
                        "TRANSFER" if f["moderate"][0] else None))
        if code.co_name == "evaluate" and code.co_filename == str(root / "upstream/eval.py"):
            f = sys._getframe(1).f_locals
            assert not f["intro"] and f["substeps"] == 4
            assert "hits" in f and not f["d"].warning.number.any()
            a, track = f["targets"], f["trajectory"]
            assert a.shape == (48 if base else 3000, 22) and len(track) == 12001
            assert np.isfinite(track).all() and np.isfinite(a).all()
            seen.update(
                commands=sha256(a.astype("<f8", copy=False).tobytes()).hexdigest(),
                eye=list(f["eye"]), release=track[0].tolist(),
                floor=int(f["hits"][0]) if len(f["hits"]) else None,
                touched=bool(f["touched"]), samples={i: track[i].tolist() for i in SAMPLES},
                trajectory=track)

    monitor.use_tool_id(tool, "pen-sensor-probe")
    try:
        monitor.register_callback(tool, monitor.events.PY_RETURN, returned)
        monitor.set_events(tool, monitor.events.PY_RETURN)
        # Each call loads its own official evaluator and new model, as released.
        official = driver.trial((seed, base, False))
    finally:
        monitor.set_events(tool, 0)
        monitor.register_callback(tool, monitor.events.PY_RETURN, None)
        monitor.free_tool_id(tool)
    track = seen.pop("trajectory")
    seen.update(passed=official["passed"], turns=official["effective_turns"])
    if base:
        e = seen["eye"]
        phase = ((e[3] + 1j * e[4]) ** 1e-6).imag * -15278875 - 139.94 * e[2] + 18.299
        seen["phase"] = int(phase // 1 % 48)
    else:
        assert seen["input"] == np.array(seen["eye"], np.float32).tolist()
    # Reuse all 12,001 poses from the official scorer, avoiding a second physics run.
    # Only the final 7 columns are read by the released endpoint test. Applying
    # that test to passing reference runs is a separate gallery comparison.
    if seen["passed"]:
        q = np.zeros((len(track), 29))
        q[:, 22:] = track
        audit = driver.analyze(q, None, ground=0, contact=1, warn=False)
        assert audit["formal_pass"] and abs(audit["formal_turns"] - seen["turns"]) < 1e-7
        audit["passed"] = bool(audit["continuous_turns"] and audit["verified_turns"] >= 10)
        seen["audit"] = audit
    return seen


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("release", type=Path)
    p.add_argument("dest", type=Path)
    p.add_argument("--seeds", type=int, nargs="+", choices=SEEDS, metavar="SEED")
    p.add_argument("--resume", action="store_true")
    args = p.parse_args()
    root = args.release.resolve()
    published = publication(root)
    if (mujoco.__version__, np.__version__) != ("3.15.0", "2.2.6"):
        raise RuntimeError("Use MuJoCo 3.15.0, NumPy 2.2.6, CPython 3.12")
    version = [platform.system(), platform.machine(), platform.python_version(),
               mujoco.__version__, np.__version__]
    sys.path.insert(0, str(root))
    driver = importlib.import_module("evaluate")
    assert driver.P == root
    prefer = [11937687497, FIRST, FIRST+2, FIRST+18, FIRST+93, SEEDS[-1]]
    order = args.seeds or list(dict.fromkeys(prefer + list(SEEDS)))
    done = set()
    if args.resume and args.dest.exists():
        for line in args.dest.read_text().splitlines():
            row = json.loads(line)
            assert row["version"] == version and row["seed"] not in done
            done.add(row["seed"])
    start = time.monotonic()
    with args.dest.open("a" if args.resume else "x") as fp:
        for seed in order:
            if seed in done:
                continue
            ws, base = (probe(driver, root, seed, b) for b in (False, True))
            assert ws["eye"] == base["eye"] and ws["release"] == base["release"]
            row = dict(seed=seed, version=version, ws=ws, base=base)
            fp.write(json.dumps(row, separators=(",", ":"), allow_nan=False) + "\n")
            fp.flush()
            done.add(seed)
            delta = [k for k in ("ws", "base") if row[k]["passed"] != published[seed][k]["passed"]]
            if len(done) % 32 == 0 or delta or len(done) < 8 or seed == order[-1]:
                print(len(done), seed, ws["passed"], base["passed"], ws["plan"]["group"],
                      ws["plan"]["adjust"], delta, f"{time.monotonic() - start:.2f}s", flush=True)


if __name__ == "__main__":
    main()
