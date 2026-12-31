"""Probe untouched PenRehearsal and the challenge evaluator with CPython 3.12+."""
from argparse import ArgumentParser
from csv import DictReader
from hashlib import sha256
from pathlib import Path
import json
import math
import platform
import runpy
import sys
import time

import mujoco
import numpy as np


MANIFEST = "7c764dc54b0fabcad33b43b82d7bf84a6a0e0cd0f47334223a0f72d1007058e2"
CSV = {
    "base128": "cacdc600165a10321f57bc5245351de346ff2c64ca3260b5511db980c3dea2af",
    "base256": "e4ab9f18916273315ccd8b92c018cab9961b480e3ed797ff1c74f6195e9fbb1a",
    "ours128": "1522b28a4ffc5e083b7fbb22636ef8b17c4e20ab400936d440da59e11789ce3e",
    "ours256": "04b9426ba87b7d5d2cda4131d468d1a725af511998470be6a4406e218f291928",
}
SEEDS = [*range(845230, 845358), *range(179201, 179457)]


def verify(file, digest):
    if sha256(file.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected bytes in {file}")


def setup(root):
    manifest = root / "FROZEN.sha256"
    verify(manifest, MANIFEST)
    for line in manifest.read_text().splitlines():
        digest, path = line.split()
        verify(root / path, digest)
    if (mujoco.__version__, np.__version__) != ("3.15.0", "2.2.6"):
        raise RuntimeError("Expected MuJoCo 3.15.0 and NumPy 2.2.6")
    authors = {}
    for tag, digest in CSV.items():
        file = root / "raw" / f"{tag}.csv"
        verify(file, digest)
        with file.open() as f:
            for row in DictReader(f):
                authors.setdefault(int(row["seed"]), {})[tag[:-3]] = [
                    int(row["passed"]), float(row["turns"])
                ]
    assert set(authors) == set(SEEDS)
    return runpy.run_path(str(root / "runner.py")), authors


def digest(data):
    return sha256(np.asarray(data, dtype="<f8").tobytes()).hexdigest()


def probe(root, runner, seed, variant):
    """Read returns using PEP 669. No replacement imports, actions, or conditions."""
    player = root / ("rehearse.py" if variant == "ours" else "upstream/365b.py")
    runner["setup"](player, False)
    out = {"tests": []}
    seen = []
    monitor = sys.monitoring
    tool = monitor.PROFILER_ID

    def returned(code, offset, result):
        if code.co_name not in ("infer", "test", "choose", "evaluate", "possibilities"):
            return
        if code.co_filename == str(player):
            if code.co_name == "infer":
                seen.append(list(result))
            elif code.co_name == "possibilities":
                out["cases"] = np.asarray(result).tolist()
            elif code.co_name == "test":
                ld = sys._getframe(1).f_locals
                d = ld["d"]
                x, y, z = d.qpos[22:25]
                reason = ("drop" if z < .10 else "spin" if not ld["total"] < -1.27
                          else "y" if not abs(y) < .045 else "x" if not abs(x + .105) < .047
                          else "z" if not z > .113 else "ok")
                assert bool(result) == (reason == "ok")
                out["tests"].append([reason, round(d.time * 50), ld["total"], x, y, z])
            elif code.co_name == "choose":
                out["choice"], out["count"] = result
        elif code.co_name == "evaluate" and code.co_filename == str(root / "upstream/eval.py"):
            ld = sys._getframe(1).f_locals
            eye = ld["eye"]
            a = ((eye[3] + 1j * eye[4]) ** 1e-6).imag * -15278875 - 139.94 * eye[2] + 18.299
            out.update(eye=eye, phase=int(a // 1 % 48), commands=digest(ld["targets"]),
                       shape=list(ld["targets"].shape), intro=len(ld["intro"]))
            if "hits" not in ld:
                out.update(reason="warning", floor=None, touched=False)
                return
            hits = ld["hits"]
            floor = int(hits[0]) if len(hits) else None
            touched = bool(ld["touched"])
            reason = ("floor" if floor is not None else "no-contact" if not touched
                      else "turns" if ld["turns"] < 10 else "pass")
            out.update(reason=reason, floor=floor, touched=touched,
                       release=ld["trajectory"][0].tolist())
            # Audit shared clock samples only. Never load these into the showcase.
            out["samples"] = {i: ld["trajectory"][i].tolist()
                              for i in (4, 40, 80, 208, 312, 400, 2000, 12000)
                              if i < ld["end"]}

    monitor.use_tool_id(tool, "pen verification")
    try:
        monitor.register_callback(tool, monitor.events.PY_RETURN, returned)
        monitor.set_events(tool, monitor.events.PY_RETURN)
        _, passed, turns, seconds = runner["one"](seed)
    finally:
        monitor.set_events(tool, 0)
        monitor.register_callback(tool, monitor.events.PY_RETURN, None)
        monitor.free_tool_id(tool)
    assert passed == (out["reason"] == "pass")
    if variant == "ours":
        assert out["count"] == len(out["tests"]) and len(seen) in (2, 3)
        assert all(x == seen[0] for x in seen)
        out["infers"] = len(seen)
        out["h"] = round(50 * math.sqrt(2 * (seen[0][2] - .155) / 9.81))
    out.update(passed=passed, turns=turns, seconds=seconds)
    return out


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--seeds", type=int, nargs="+", choices=SEEDS, metavar="SEED")
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args()
    root = args.release.resolve()
    runner, authors = setup(root)
    seeds = args.seeds or SEEDS
    started = time.monotonic()
    done = set()
    version = [platform.system(), platform.machine(), platform.python_version(),
               mujoco.__version__, np.__version__]
    if args.resume and args.output.exists():
        for line in args.output.read_text().splitlines():
            row = json.loads(line)
            assert row["version"] == version and row["seed"] not in done
            done.add(row["seed"])
    with args.output.open("a" if args.resume else "x") as f:
        for seed in seeds:
            if seed in done:
                continue
            base = probe(root, runner, seed, "base")
            ours = probe(root, runner, seed, "ours")
            assert base["eye"] == ours["eye"] and base["release"] == ours["release"]
            record = dict(seed=seed, version=version, published=authors[seed],
                          base=base, ours=ours)
            f.write(json.dumps(record, separators=(",", ":"), allow_nan=False) + "\n")
            f.flush()
            done.add(seed)
            if len(done) % 16 == 0 or len(done) < 6 or seed == seeds[-1]:
                print(len(done), seed, base["reason"], ours["reason"],
                      "candidate", ours["choice"], "trials", ours["count"],
                      f"{time.monotonic() - started:.2f}s", flush=True)


if __name__ == "__main__":
    main()
