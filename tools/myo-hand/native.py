"""Export MyoSuite's compiled hand and run the author's evaluator, unchanged.

The observation and command arrays are temporary inputs to compare.mjs.
The gallery never reads them. Use one process per CPU and one BLAS thread.
"""
import argparse
import csv
import gzip
import hashlib
import importlib.metadata as metadata
import json
import os
import platform
import sys
import time
import urllib.request
from pathlib import Path

for k in ["OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS",
          "VECLIB_MAXIMUM_THREADS", "BLIS_NUM_THREADS", "NUMEXPR_NUM_THREADS"]:
    os.environ[k] = "1"

ROOT = Path(__file__).resolve().parent
LAB = ROOT.parents[1] / "docs" / "lab" / "myo-hand"
PIN = json.loads((ROOT / "source.json").read_text())
BASE = 15970000
EXTRA = 20271269
FAILURES = [15970037, 15970157, 15970176, 15970183]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify(source, download):
    for relpath, sha in PIN["files"].items():
        p = source / relpath
        if not p.exists() and download:
            url = f"https://raw.githubusercontent.com/{PIN['repo']}/{PIN['commit']}/{relpath}"
            with urllib.request.urlopen(url, timeout=45) as r:
                raw = r.read(500000)
            if digest(raw) != sha:
                raise ValueError(relpath)
            p.parent.mkdir(exist_ok=True, parents=True)
            p.write_bytes(raw)
        if digest(p.read_bytes()) != sha:
            raise ValueError(f"Unexpected source digest for {relpath}")
    for name in ("hand.py", "hand_pulses.npz", "hand_correction.npz", "hand_bursts.npz"):
        if (source / "myo_reach_hl" / name).read_bytes() != (LAB / (name + ".txt" if name.endswith(".py") else name)).read_bytes():
            raise ValueError(f"Different browser input {name}")


def metadata_hand(env):
    e = env.unwrapped
    m = e.model
    assert (m.nq, m.nv, m.nu, m.na) == (23, 23, 39, 39)
    assert e.target_sampling == "box" and e.normalize_act
    assert e.dt == .02 and env.spec.max_episode_steps == 100
    assert m.opt.timestep == .002
    return dict(
        environment=env.spec.id,
        limits=e.far_th,
        goals=e.target_sids,
        tips=e.tip_sids,
        bounds=[np.asarray(span).tolist() for span in e.target_reach_range.values()],
        qpos=e._init_qpos.tolist(),
        qvel=e._init_qvel.tolist(),
        muscles=[m.actuator(i).name for i in range(m.nu)],
        tendons=m.actuator_trnid[:, 0].tolist(),
    )


def export(env, folder):
    e = env.unwrapped
    m = e.model
    # Targets are always sampled on reset, even when the two box corners
    # coincide. Do not package a preselected random goal.
    old = m.site_pos[e.target_sids].copy()
    m.site_pos[e.target_sids] = 0
    b = np.empty(mujoco.mj_sizeModel(m), np.uint8)
    mujoco.mj_saveModel(m, None, b)
    m.site_pos[e.target_sids] = old
    raw = b.tobytes()
    # Strip absolute build paths. The NUL-delimited mesh file labels have
    # no role in compiled dynamics. Preserve all offsets.
    for path in m.paths.split(b"\0"):
        if path.startswith(b"/"):
            name = path.rsplit(b"/", 1)[-1]
            raw = raw.replace(path + b"\0", name.ljust(len(path), b"\0") + b"\0")
    if b"/Users/" in raw or b"/home/" in raw:
        raise ValueError("Unexpected absolute path")
    (folder / "hand.mjb.gz").write_bytes(gzip.compress(raw, compresslevel=6, mtime=0))
    return dict(bytes=len(raw), sha=digest(raw))


class Tap:
    """Observe only public calls to Gym. The upstream loop makes each decision."""
    def __init__(self, env):
        self.env = env
        self.unwrapped = env.unwrapped
        self.action_space = env.action_space
        self.series = []

    def reset(self, **kwargs):
        obs, info = self.env.reset(**kwargs)
        self.pre = obs.copy()
        self.goal = self.unwrapped.data.site_xpos[self.unwrapped.target_sids].copy()
        return obs, info

    def step(self, action):
        cmd = action.copy()
        result = self.env.step(action)
        obs, _, done, _, info = result
        d = self.unwrapped.data
        dist = np.linalg.norm(self.goal - d.site_xpos[self.unwrapped.tip_sids])
        row = np.concatenate((self.pre, cmd, d.ctrl, obs,
                              [info["solved"], dist * 1000, done, d.warning.number.any()]))
        assert row.size == 312
        self.series.append(row.astype("<f4"))
        self.pre = obs.copy()
        return result


def run(args):
    from myo_reach_hl import make_env
    from myo_reach_hl.bench import trial
    per = {}
    with (args.source / "results" / "reaches.csv").open() as f:
        for r in csv.DictReader(f):
            if r["mode"] == "feedback" and r["task"].startswith("hand-"):
                per[r["task"], int(r["seed"])] = r
    assert len(per) == 257
    assert sorted(seed for (_, seed), r in per.items() if r["success"] == "0") == FAILURES
    versions = {k: metadata.version(k) for k in PIN["versions"]}
    assert versions == PIN["versions"] and sys.version_info[:2] == (3, 12), versions
    out = args.out
    out.mkdir(exist_ok=True, parents=True)
    (out / "inputs").mkdir(exist_ok=True)
    report = dict(python=platform.python_version(), system=platform.system(), arch=platform.machine(),
                  versions=versions, source=PIN["commit"])
    (out / "system.json").write_text(json.dumps(report, indent=2) + "\n")
    print(report, flush=True)
    model = {}
    rows = []
    start = time.monotonic()
    for mode, seeds in [
        ("random", [BASE, 15970044, *FAILURES, EXTRA] if args.quick else
         [*range(BASE, BASE+256), *range(EXTRA, EXTRA+16)]),
        ("fixed", [BASE]),
    ]:
        name = "hand-" + mode
        env = make_env(name)
        try:
            model[mode] = metadata_hand(env)
            if mode == "random":
                model["model"] = export(env, out)
                print(model["model"], flush=True)
            for seed in seeds:
                group = "extra" if (name, seed) not in per else mode
                ref = per.get((name, seed), {})
                recorder = Tap(env)
                result = trial(recorder, name, seed, "feedback")
                key = f"{mode}-{seed}"
                payload = recorder.goal.astype("<f8").tobytes() + np.stack(recorder.series).tobytes()
                (out / "inputs" / (key+".bin")).write_bytes(payload)
                row = {"group": group, "seed": seed, "sha256": digest(payload)}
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
    for field in ["qpos", "qvel", "goals", "tips", "muscles", "tendons"]:
        assert model["fixed"][field] == model["random"][field], field
    (out / "config.json").write_text(json.dumps(model, indent=2) + "\n")
    with (out / "native.csv").open("w", newline="") as stream:
        w = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    for g in ("random", "fixed", "extra"):
        part = [r for r in rows if r["group"] == g]
        print(g, len(part), "success", sum(r["native_success"] for r in part),
              "strict", sum(r["native_below20"] for r in part))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path, help="clean checkout or empty directory")
    parser.add_argument("--download", action="store_true", help="obtain missing pinned inputs")
    parser.add_argument("--out", required=True, type=Path, help="separate scratch directory")
    parser.add_argument("--quick", action="store_true")
    args = parser.parse_args()
    verify(args.source, args.download)
    import mujoco
    import numpy as np
    sys.path.insert(0, str(args.source.resolve()))
    run(args)
