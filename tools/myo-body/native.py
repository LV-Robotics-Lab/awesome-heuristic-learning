"""Record original floor model and benchmark inputs independently of the website."""
import argparse
import csv
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import platform
import sys
import time
import urllib.request

for key in ["OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS",
            "VECLIB_MAXIMUM_THREADS", "BLIS_NUM_THREADS", "NUMEXPR_NUM_THREADS"]:
    os.environ[key] = "1"

ROOT = Path(__file__).resolve().parent
LAB = ROOT.parents[1] / "docs" / "lab" / "myo-body"
PIN = json.loads((ROOT/"source.json").read_text())
BASE = 15970000
EXTRA = 20271269
EXAMPLES = [BASE, 15970075, 15970017, 15970205, 15970139, 15970145, EXTRA]


def digest(b):
    return hashlib.sha256(b).hexdigest()


def verify(source, download):
    for relpath, sha in PIN["files"].items():
        p = source / relpath
        if not p.exists() and download:
            url = f"https://raw.githubusercontent.com/{PIN['repo']}/{PIN['commit']}/{relpath}"
            with urllib.request.urlopen(url, timeout=60) as r:
                raw = r.read(3_000_000)
            if digest(raw) != sha:
                raise ValueError(relpath)
            p.parent.mkdir(exist_ok=True, parents=True)
            p.write_bytes(raw)
        if digest(p.read_bytes()) != sha:
            raise ValueError(f"Unexpected source digest for {relpath}")
        if relpath.startswith("myo_reach_hl/"):
            b = LAB / (p.name + (".txt" if p.suffix == ".py" else ""))
            if p.read_bytes() != b.read_bytes():
                raise ValueError(f"Different browser input {relpath}")


def metadata(env):
    from myosuite.integrations.musclemimic import fullbody_model as fm
    m, d = env.model, env.data
    env.reset(seed=BASE)
    cfg = dict(jointTokens=fm.FINGER_JOINT_TOKENS, muscleTokens=fm.FINGER_MUSCLE_TOKENS,
               sites=fm.FULLBODY_BODY2SITES_FOR_MIMIC, memory=fm.MIMIC_FULLBODY_ARENA_BYTES,
               tip=env.tip, head=env.head,
               size={name: int(getattr(m, name)) for name in
                     "nq nv nbody ngeom nmesh nsite nu na ntendon nwrap".split()})
    assert m.nu == m.na == 354 and m.opt.timestep == 0.002
    for key in ("qpos", "qvel", "act", "ctrl", "qacc_warmstart"):
        values = getattr(d, key)
        cfg[key] = values.tolist() if np.any(values) else []
    assert d.time == 0
    return cfg


class Tap:
    """Delegate reset/step without modifying the observation, program or score."""
    def __init__(self, env):
        self.env = env
        self.action_space = env.action_space
        self.unwrapped = env.unwrapped
        self.series = []

    def reset(self, **kwargs):
        obs, info = self.env.reset(**kwargs)
        self.pre = obs.copy()
        self.goal = info["target_xyz"].copy()
        return obs, info

    def step(self, action):
        cmd = action.copy()
        result = self.env.step(action)
        obs, _, done, _, info = result
        d = self.unwrapped.data
        row = np.concatenate((self.pre, cmd, d.ctrl, obs,
                              [info["solved"], info["distance_m"] * 1000, info["upright"],
                               info["root_height"], info["head_height"], d.ncon, done]))
        assert row.size == 1435
        self.series.append(row.astype("<f4"))
        self.pre = obs.copy()
        return result


def run(args):
    from myo_reach_hl import make_env
    from myo_reach_hl.bench import trial
    per = {}
    with (args.source/"results"/"reaches.csv").open() as f:
        for r in csv.DictReader(f):
            if r["task"].startswith("body-"):
                per[r["task"], r["mode"], int(r["seed"])] = r
    assert len(per) == 514
    expected = {k:v for k, v in (s.split("==") for s in
                (ROOT/"requirements.txt").read_text().splitlines() if "==" in s)}
    versions = {k: importlib.metadata.version(k) for k in expected}
    assert versions == expected and sys.version_info[:2] == (3, 12), versions
    out = args.out
    out.mkdir(exist_ok=True, parents=True)
    (out/"inputs").mkdir(exist_ok=True)
    report = dict(python=platform.python_version(), system=platform.system(), arch=platform.machine(),
                  versions=versions, source=PIN["commit"])
    (out/"system.json").write_text(json.dumps(report, indent=2)+"\n")
    print(report, flush=True)
    rows = []
    start = time.monotonic()
    for mode, seeds in [
            ("random", EXAMPLES if args.quick else [*range(BASE, BASE+256), *range(EXTRA, EXTRA+16)]),
            ("fixed", [BASE])]:
        name = "body-" + mode
        env = make_env(name)
        try:
            cfg = metadata(env)
            if mode == "random":
                model = cfg
                (out/"settings.json").write_text(json.dumps(model, indent=2)+"\n")
            else:
                assert cfg == model
            for seed in seeds:
                for policy in ["feedback", "open"]:
                    ref = per.get((name, policy, seed), {})
                    group = mode if ref else "extra"
                    recorder = Tap(env)
                    result = trial(recorder, name, seed, policy)
                    key = f"{mode}-{policy}-{seed}"
                    payload = recorder.goal.astype("<f8").tobytes() + np.stack(recorder.series).tobytes()
                    (out/"inputs"/(key+".bin")).write_bytes(payload)
                    row = {"group": group, "policy": policy, "seed": seed, "sha256": digest(payload)}
                    for k in ["success", "peak_point_mm", "below20"]:
                        row["author_"+k] = ref.get(k, "")
                    for k in ["steps", "complete", "fault", "success", "peak_point_mm", "below20"]:
                        row["native_"+k] = result[k]
                    rows.append(row)
                    if args.quick or len(rows) % 16 == 0:
                        print(len(rows), key, result["peak_point_mm"], result["success"],
                              f"{time.monotonic()-start:.2f}s", flush=True)
        finally:
            env.close()
    with (out/"native.csv").open("w", newline="") as stream:
        w = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    for g in ("random", "fixed", "extra"):
        for p in ("feedback", "open"):
            part = [r for r in rows if r["group"] == g and r["policy"] == p]
            print(g, p, len(part), "success", sum(r["native_success"] for r in part),
                  "strict", sum(r["native_below20"] for r in part))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--download", action="store_true", help="obtain missing files in a clean folder")
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--quick", action="store_true")
    args = parser.parse_args()
    verify(args.source, args.download)
    import numpy as np
    sys.path.insert(0, str(args.source.resolve()))
    run(args)
