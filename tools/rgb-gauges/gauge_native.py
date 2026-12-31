"""Pinned, ordinary Gymnasium and unmodified T2 Python, single process.

Full-precision states and tick positions are private numerical test inputs.
No such files are shipped to or loaded by the interactive page.
"""
import argparse
import csv
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import platform
import struct
import sys
import time


def helper():
    spec = importlib.util.spec_from_file_location("fixtures", Path(__file__).with_name("package.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# Include all three A discrepancies and a helpful and an adverse example per pair.
EXAMPLES = ("3088134597945439696", "8288083644044454022", "1964250563522369224",
            "7731492949263645730", "7696683490340433806", "4172764758649103331",
            "6985472685318386486", "4942314535217790134", "4031476163120155714")


def run(judge, code, seed, variant, digest):
    arena = judge["make"](int(seed), variant)
    assert arena.case_id == digest
    scope, trace, actions = {}, hashlib.sha256(), hashlib.sha256()
    exec(code, scope)
    data = bytearray()
    frames = hashlib.sha256()
    while arena.status == "playing":
        frame = arena.image()
        assert type(frame) is bytes and len(frame) == 4626
        ticks = [(frame.index(judge["TICK"], k, k + 771) - k) // 3 for k in range(0, 4626, 771)]
        act, reason = scope["decide"](frame)
        msg = json.dumps([act, reason], sort_keys=True, ensure_ascii=True).encode()
        trace.update(frame + msg + b"\n")
        frames.update(frame)
        actions.update(bytes([act]))
        arena.step(act)
        data.extend(struct.pack("<6HB4d", *ticks, act, *arena.env.unwrapped.state))
    return data, dict(steps=arena.steps, status=arena.status, score=arena.score, trace=trace.hexdigest(),
                      actions=actions.hexdigest(), frames=frames.hexdigest())


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--paired", type=Path, default=Path(__file__).with_name("paired.csv"))
    p.add_argument("--quick", action="store_true")
    p.add_argument("--resume", action="store_true")
    args = p.parse_args()
    t0 = time.monotonic()
    hp = helper()
    base = args.source / "experiments/feedback"
    checked = hp.original(base)
    matrix, local, original = hp.cases(checked, args.paired)
    judge = {}
    exec(compile(checked["task/judge.py"], "judge.py", "exec"), judge)
    versions = (platform.python_version(), judge["np"].__version__, judge["gym"].__version__)
    if versions[1:] != ("2.4.1", "1.2.3"):
        raise ValueError("Match the pinned T2 requirements first")
    dest = args.output
    dest.mkdir(exist_ok=True, parents=True)
    results = {}
    meta = {"pin":hp.PIN, "versions": list(versions), "host": platform.system()+" "+platform.machine(),
            "script":hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "paired":hashlib.sha256(args.paired.read_bytes()).hexdigest()}
    for name in hp.KEYS:
        code = compile(checked[f"policies/{name}.py"], name + ".py", "exec")
        rows = []
        for seed, group, fingerprint in matrix:
            if args.quick and seed not in EXAMPLES:
                continue
            dst = dest / f"{name}-{seed}.bin"
            marker = dst.with_suffix(".json")
            cache = json.loads(marker.read_text()) if args.resume and marker.exists() and dst.exists() else {}
            if cache.get("meta") == meta and cache["row"]["sha"] == hashlib.sha256(dst.read_bytes()).hexdigest():
                rows.append(cache["row"])
                continue
            data, row = run(judge, code, seed, "standard" if group=="test" else "stress", fingerprint)
            ref, auth = local[group,name,seed], original[group,name,seed]
            assert row["steps"] * 45 == len(data)
            dst.write_bytes(data)
            row.update(name=name, seed=seed, group=group, fingerprint=fingerprint, sha=hashlib.sha256(data).hexdigest(),
                       paired=int(ref["steps"]), author=int(auth["steps"]), authorStatus=auth["status"],
                       authorTrace=auth["trace"], authorScore=int(auth["score"]))
            tmp = marker.with_suffix(".tmp")
            tmp.write_text(json.dumps(dict(row=row, meta=meta)))
            os.replace(tmp, marker)
            rows.append(row)
        results[name] = rows
        print(name, len(rows), "episodes", sum(x["steps"] for x in rows), "steps",
              sum(x["trace"] == x["authorTrace"] for x in rows), "published traces",
              sum(x["steps"] == x["paired"] for x in rows), "paired counts",
              round(time.monotonic()-t0, 1), "s", flush=True)
    (dest/"index.json").write_text(json.dumps(dict(meta=meta, results=results),indent=2)+"\n")
    assert all(len(rows)==(9 if args.quick else 400) for rows in results.values())


if __name__ == "__main__":
    main()
