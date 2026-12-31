"""Record a fresh single-worker run of the original Pixel Code Policy evaluator.

Keep reference images and trajectories outside the site. Each gzip file begins
with a JSON line followed by uint8 HWC camera frames, then little-endian
float64 physics rows at 100 Hz. Row zero follows the author's reset step.
"""

import argparse
import gzip
import json
import os
import platform
import struct
import sys
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path

for key in (
    "OPENBLAS_NUM_THREADS",
    "OMP_NUM_THREADS",
    "VECLIB_MAXIMUM_THREADS",
    "OPENCV_FOR_THREADS_NUM",
):
    os.environ[key] = "1"
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")
os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")

import numpy as np

LAB = Path(__file__).resolve().parents[2] / "docs/lab/pixel"
FIELDS = [
    "disc_x",
    "disc_y",
    "disc_vx",
    "disc_vy",
    "block_x",
    "block_y",
    "heading",
    "block_vx",
    "block_vy",
    "angular",
    "contacts",
]


def release(upstream):
    index = json.loads((LAB / "release.json").read_text())
    for local, row in index["files"].items():
        file = upstream / row["path"]
        if sha256(file.read_bytes()).hexdigest() != row["sha256"]:
            raise ValueError(f"Use {file} at {index['commit']}")
        if (LAB / local).read_bytes() != file.read_bytes():
            raise ValueError(f"Local copy differs from {file}")
    return index["commit"]


class Recorder:
    def __init__(self, out):
        self.out = out
        self.row = None
        self.rows = []

    def physical(self):
        e = self.env.unwrapped
        a, b = e.agent, e.block
        self.frames.extend(
            struct.pack(
                "<11d",
                *a.position,
                *a.velocity,
                *b.position,
                b.angle,
                *b.velocity,
                b.angular_velocity,
                e.n_contact_points,
            )
        )

    def install(self, evaluator, rt):
        factory, validate = evaluator.make_env, rt.check_actions

        def checked(cfg, actions):
            chunk = validate(cfg, actions)
            self.row["chunks"].append([len(self.row["steps"]), chunk.tolist()])
            return chunk

        def wrap(task):
            self.env = factory(task)
            reset, step = self.env.reset, self.env.step

            def setup(seed):
                self.save()
                obs, info = reset(seed=seed)
                self.row = dict(seed=seed, chunks=[], steps=[])
                self.frames = bytearray()
                self.images = bytearray(obs["pixels"].tobytes())
                self.physical()
                space = self.env.unwrapped.space
                tick = space.step

                def capture(dt):
                    tick(dt)
                    self.physical()

                space.step = capture
                return obs, info

            def advance(a):
                obs, r, term, trunc, info = step(a)
                self.row["steps"].append(
                    [
                        *a.tolist(),
                        float(info["coverage"]),
                        float(r),
                        bool(term),
                        bool(trunc),
                    ]
                )
                self.images.extend(obs["pixels"].tobytes())
                return obs, r, term, trunc, info

            self.env.reset, self.env.step = setup, advance
            return self.env

        evaluator.make_env, rt.check_actions = wrap, checked

    def save(self):
        if self.row is None:
            return
        n = len(self.row["steps"])
        assert len(self.images) == (1 + n) * 96 * 96 * 3
        assert len(self.frames) == (1 + n * 10) * len(FIELDS) * 8
        path = self.out / f"{self.row['seed']}.gz"
        temp = path.with_suffix(".gz.part")
        with gzip.GzipFile(str(temp), "wb", compresslevel=2, mtime=0) as f:
            f.write(json.dumps(self.row, separators=(",", ":")).encode() + b"\n")
            f.write(self.images)
            f.write(self.frames)
        temp.replace(path)
        self.row = None


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("upstream", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--seeds", default="1000:1500", help="start:stop")
    args = ap.parse_args()
    if args.out.resolve().is_relative_to(LAB.parents[1]):
        raise ValueError("Keep native recordings outside docs")
    pin = release(args.upstream)
    sys.path.insert(0, str(args.upstream / "claude_exploration_setup/push_t"))
    import eval_pusht
    import pcp_runtime as rt
    import pymunk

    start, stop = map(int, args.seeds.split(":"))
    seeds = list(range(start, stop))
    assert 0 < len(seeds) <= 500
    args.out.mkdir(parents=True, exist_ok=True)
    run = args.out / f"log-{start}-{stop}"
    run.mkdir(exist_ok=True)
    log = run / f"episodes_{start}.jsonl"
    if log.exists():
        raise FileExistsError(f"Select a new output folder, {log} already exists")
    rec = Recorder(args.out)
    rec.install(eval_pusht, rt)
    bundle = args.upstream / "sim_tasks/push_t/policy"
    records = eval_pusht.run_worker(
        ("pusht", str(bundle.resolve()), seeds, str(run), set())
    )
    rec.save()
    assert len(records) == len(seeds) and not any(r["error"] for r in records)
    profile = {
        p: version(p)
        for p in [
            "gym-pusht",
            "gymnasium",
            "pymunk",
            "pygame",
            "numpy",
            "scipy",
            "shapely",
            "opencv-python-headless",
            "imageio",
            "pillow",
        ]
    }
    profile.update(
        python=platform.python_version(),
        machine=platform.machine(),
        chipmunk=pymunk.chipmunk_version,
        commit=pin,
        fields=FIELDS,
    )
    (args.out / "versions.json").write_text(json.dumps(profile, indent=2) + "\n")
    stats = dict(
        seeds=args.seeds,
        episodes=len(records),
        success=sum(r["success"] for r in records),
        steps=sum(r["steps"] for r in records),
        mean_peak=float(np.mean([r["max_reward"] for r in records])),
        failed=[r["seed"] for r in records if not r["success"]],
    )
    (run / "summary.json").write_text(json.dumps(stats, indent=2) + "\n")
    print(stats)


if __name__ == "__main__":
    main()
