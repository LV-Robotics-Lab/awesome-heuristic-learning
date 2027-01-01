"""Recompute the C99 locomotion experiments and verify upstream receipts.

Run this in a fresh directory. Only transcripts requested by --frames are saved
locally, outside docs/. No upstream trajectory is needed or loaded.
"""
import argparse
import ast
import ctypes as ct
from hashlib import sha256
import json
from pathlib import Path
import platform
import subprocess
import sys
from time import monotonic
from unittest.mock import patch

import mujoco as mj
import numpy as np

from deps import BATCHES, HISTORICAL
from meshes import GOLDEN, names

WEB = Path(__file__).resolve().parents[2] / "docs/lab/microduck-zero"


def digest(b):
    return sha256(b).hexdigest()


def output(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n")


def policies(root):
    """The source release builds two unrelated translation units alongside zero.c.
    Select just the locomotion unit. Keep Python ctypes, flags, and function bodies.
    """
    assert subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"]).decode().strip() == GOLDEN
    sys.path[:0] = [str(root), str(WEB)]
    from lab import policy as p
    original = Path(p.__file__).read_text()
    old = '("zero.c", "behavior.c", "voice.c")'
    assert original.count(old) == 1
    exec(compile(original.replace(old, '("zero.c",)'), p.__file__, "exec"), vars(p))
    from lab import sim, experiments
    from tasks import catalog
    model = sim.model()
    return model, catalog()


def verify_inputs(root, jobs):
    """Verify the archived inputs, including Python before it moved under lab/."""
    from lab.history_store import STORE, receipt, read_object
    from lab.policy import SOURCE
    recorded = {}
    files, hashes = names(root / "model")
    for f in files[:4]:
        assert digest((root / "model/assets" / f).read_bytes()) == hashes[f]
    same = [str((SOURCE / ("zero." + x)).relative_to(root)) for x in ("c", "h")]
    same += ["model/assets.sha256", "model/robot_walk.xml", "model/scene_walk.xml", "gait_rounds.json"]
    for batch in BATCHES:
        base = STORE / "batches" / batch
        assert receipt(base) == (STORE / "receipts" / batch).read_bytes()
        start = json.loads((base / "start.json").read_text())
        end = json.loads((base / "end.json").read_text())
        assert end["error"] is None and start["id"] == batch
        assert start["versions"]["mujoco"] == mj.__version__ == "3.4.0"
        assert start["versions"]["numpy"] == np.__version__ == "2.2.6"
        for file in same:
            assert start["inputs"][file] == digest((root / file).read_bytes()), file
        for filename, key in zip(("policy.py","sim.py","rounds.py","experiments.py"), HISTORICAL, strict=True):
            assert start["inputs"][filename] == key
            before = read_object(STORE, key).decode()
            after = (root / "lab" / filename).read_text()
            def functions(x):
                tree = ast.parse(x)
                return {f.name: ast.dump(f) for f in tree.body if isinstance(f, (ast.FunctionDef, ast.ClassDef))}
            # Disregard the new package prefix of the unused optional Alpha import,
            # and the path change in rebuild()'s cache key. Nothing in the loop.
            new = functions(after.replace("from lab.baseline", "from baseline").replace(
                'LAB_DIR / "', 'ROOT / "'))
            assert functions(before) == new, filename
        raw = (base / "trials.jsonl").read_bytes()
        assert digest(raw) == end["journal"] and len(raw.splitlines()) == end["count"]
        for line in raw.splitlines():
            obj = json.loads(line)
            result, name = obj["result"], obj["key"].removesuffix(".bin")
            if result["engine"] != "C99":
                assert name.startswith("alpha-")
                continue
            assert obj["object"] == end["files"][obj["key"]]
            assert name not in recorded
            job = jobs[name]
            assert tuple(result["force"]) == job.get("push", (0, 0)) and result["pushStart"] == job.get("push_start")
            assert result.get("params") == job.get("gait")
            recorded[name] = {"f32": obj["object"], "result": {
                k: v for k,v in result.items() if k not in ("force", "pushStart", "engine", "width", "params")}}
    assert list(recorded) == list(jobs)[:381]
    return recorded


def native(model, name, job, output_dir=None, detailed=False):
    from lab import sim as s, experiments as e
    captures, rows, support = {}, [], []
    floor = model.geom("floor").id
    feet = (model.geom("left_foot_collision").id, model.geom("right_foot_collision").id)

    def run(*args, **kwargs):
        captures["data"] = s.run(*args, **kwargs)
        return captures["data"]

    def save(path, data, **kwargs):
        assert len(data) == 4 * 125 * len(rows)
        captures["digest"] = digest(data)

    class Tap(s.Zero):
        def step(self, *args):
            target, done = super().step(*args)
            state = self.state
            inputs = np.frombuffer(ct.string_at(ct.addressof(self.inputs), ct.sizeof(self.inputs)), dtype="<f8")
            rows.append((*inputs, done, state.yaw_avg, state.braking,
                         state.elapsed_us, state.brake_us, state.last_dt_us))
            return target, done

    advance = mj.mj_step
    def split(m, d, substeps):
        assert substeps == 4
        for _ in range(substeps):
            advance(m, d)
            pairs = {b if a == floor else a for a, b in d.contact.geom if a == floor or b == floor}
            support.append(int(feet[0] in pairs) | (int(feet[1] in pairs) << 1))

    with patch.object(s, "Zero", Tap), patch.object(e, "run", run), patch.object(e, "save", save), \
         patch.object(mj, "mj_step", split if detailed else advance):
        result = e.record_trial(model, job["task"], Path(name + ".bin"),
                                **{k:v for k,v in job.items() if k != "task"})
    frames = np.column_stack((rows, captures["data"])).astype("<f8")
    assert frames.shape == (len(rows), 71) and np.isfinite(frames).all()
    record = {k:v for k,v in result.items() if k not in ("force", "pushStart", "engine", "width")}
    record = dict(n=len(rows), result=record, f32=captures["digest"], f64=digest(frames.tobytes()))
    if output_dir:
        (output_dir / (name + ".f64")).write_bytes(frames.tobytes())
    if detailed:
        # Pre-integration contact solves at 200 Hz. Align with support_stats:
        # ignore the first 1.6 seconds and end at the 2 m arrival sample.
        air = np.asarray(support) == 0
        lo, hi = 320, round(record["result"]["arrival"] * 200)
        def phases(a):
            return int(np.count_nonzero(np.diff(np.r_[False, a].astype(int)) == 1))
        record["air"] = dict(phaseCount=phases(air[lo:hi]), all=phases(air),
                             samples=int(air[lo:hi].sum()), supportHash=digest(bytes(support)))
    return record


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("out", type=Path)
    cli.add_argument("--frames", action="store_true", help="Store local input and output packets for check.mjs")
    cli.add_argument("--cases", nargs="+", help="Optional quick subset by trial name")
    args = cli.parse_args()
    root, out = args.source.resolve(), args.out
    out.mkdir(exist_ok=True, parents=True)
    frames = out / "packets" if args.frames else None
    if frames:
        frames.mkdir(exist_ok=True)
    m, jobs = policies(root)
    from lab import policy as p
    claims = verify_inputs(root, jobs)
    output(out / "published.json", claims)
    print("Inputs, receipts and controller parameters verified", len(claims), flush=True)
    cfg = dict(mujoco=mj.__version__, numpy=np.__version__, python=platform.python_version(),
               system=platform.system(), arch=platform.machine(), source=GOLDEN,
               cc=subprocess.check_output(["cc", "--version"], text=True).splitlines()[0])
    from lab.sim import HZ
    output(out / "inputs.json", dict(home=m.key("STAND").ctrl.tolist(), hz=HZ,
                                    fields=p.Gait.names, modes=p.MODES, jobs=jobs))
    records = {}
    t = monotonic()
    for i, name in enumerate(args.cases or list(jobs)):
        value = records[name] = native(m, name, jobs[name], frames)
        if name == "sprint-walk":
            split = native(m, name, jobs[name], detailed=True)
            value["air"] = split["air"]
            assert split == value
        expected = claims.get(name)
        if i % 25 == 0 or args.cases:
            print(i, name, value["n"], value["result"]["passed"], value["result"].get("arrival"),
                  "published f32", None if not expected else expected["f32"] == value["f32"],
                  "elapsed", round(monotonic()-t, 2), flush=True)
    output(out / "native.json", dict(config=cfg, records=records))
    shared = {k for k in records if k in claims}
    print(cfg)
    print("Trials", len(records), "time", round(monotonic()-t, 1), "steps", sum(v["n"] for v in records.values()))
    print("Published n", len(shared), "f32", sum(claims[k]["f32"] == records[k]["f32"] for k in shared),
          "metrics",sum(claims[k]["result"] == records[k]["result"] for k in shared),
          "passed/fell",sum(all(claims[k]["result"][f] == records[k]["result"][f]
                                for f in ("passed","fell")) for k in shared))


if __name__ == "__main__":
    main()
