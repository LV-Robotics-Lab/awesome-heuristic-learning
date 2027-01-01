"""Run the verified evaluate.py ImageSocket with the original ZIP and judge."""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from unittest.mock import patch

from source import SELECTION, WITNESSES, cases, sha


def environment(root):
    sys.path.insert(0, str(root))
    if sys.platform == "darwin":
        os.environ["MUJOCO_GL"] = "glfw"
    import evaluate as ev
    return ev


def spawn(base):
    def mac(*args, **opts):
        if sys.platform == "darwin" and opts.get("env", {}).get("MUJOCO_GL") == "egl":
            opts["env"].pop("MUJOCO_GL")
        return base(*args, **opts)
    return mac


def execute(ev, row, folder, sight="live"):
    """Optional diagnostic recording. The default uses the unchanged RGB replies."""
    cls, np = ev.policy.Policy, ev.numpy
    step, connect, view = cls.step, cls.connect, cls.view
    frames, commands, transforms, states = [], [], [], []
    camera = []
    if folder:
        folder.mkdir(parents=True, exist_ok=True)

    def start(self, m, d, *a):
        if folder:
            states.append(d.qpos.copy())
        return connect(self, m, d, *a)

    def capture(self, k):
        rgb = view(self, k)
        # Optional comparison cases only. Always render the real frame first,
        # then withhold it from the planner on the named requests.
        if sight != "live":
            assert not folder and k == 0
            camera.append(rgb.copy())
            if sight == "stale":
                rgb = camera[0]
            elif sight == f"skip-{len(camera)}":
                rgb = camera[-2]
        if folder:
            frames.append(rgb.tobytes())
            transforms.append(np.r_[self.d.geom_xpos.ravel(), self.d.geom_xmat.ravel()])
        return rgb

    def target(self):
        values = step(self)
        if folder:
            commands.append(values.tobytes())
        return values

    with patch.object(subprocess, "Popen", spawn(subprocess.Popen)), \
            patch.object(cls, "connect", start), patch.object(cls, "view", capture), \
            patch.object(cls, "step", target):
        r = ev.run((row["task"], row["seed"], row["extra"]))
    if "exception" in r:
        raise RuntimeError(r["exception"])
    if folder:
        assert [sha(frame) for frame in frames] == [t["sha256"] for t in r["trace"]]
        assert sha(b"".join(commands)) == r["command_sha256"]
        (folder/"rgb.bin").write_bytes(b"".join(frames))
        (folder/"control.bin").write_bytes(b"".join(commands))
        np.array(transforms, dtype="<f8").tofile(folder/"pose.bin")
        np.array(states[0], dtype="<f8").tofile(folder/"start.bin")
        (folder/"record.json").write_text(json.dumps(r))
    return r


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--witness", type=Path, help="Diagnostic bytes outside the website for 21 starts")
    subset = p.add_mutually_exclusive_group()
    subset.add_argument("--keys", nargs="+")
    subset.add_argument("--witness-only", action="store_true", help="Only the 21 diagnostic starts")
    subset.add_argument("--all", action="store_true", help="All seven public blocks")
    p.add_argument("--max-new", type=int, help="End after this many new trials for a resumable run")
    args = p.parse_args()
    root = args.checkout.resolve()
    source = cases(root)
    ev = environment(root)
    print(sys.version.split()[0], ev.numpy.__version__, ev.scipy.__version__, ev.mujoco.__version__)
    selected = list(source) if args.all else WITNESSES if args.witness_only else (
        args.keys or list(dict.fromkeys(WITNESSES + SELECTION)))
    done = set()
    if args.output.is_file():
        done = {json.loads(x)["case"] for x in args.output.read_text().splitlines()}
    before = len(done)
    t = time.monotonic()
    args.output.parent.mkdir(exist_ok=True, parents=True)
    with args.output.open("a", buffering=1) as out:
        for key in selected:
            if key in done:
                continue
            if args.max_new and len(done) - before >= args.max_new:
                break
            original = source[key]
            wanted = args.witness and (key in WITNESSES or args.keys)
            r = execute(ev, original, args.witness/key if wanted else None)
            out.write(json.dumps(dict(case=key, **r), separators=(",", ":")) + "\n")
            done.add(key)
            track = [(f["tick"], f["view"]) for f in r["trace"]]
            print(len(done), key, r["task"], r["steps"], r["result"]["passed"],
                  "schedule", track == [(f["tick"], f["view"]) for f in original["trace"]],
                  "rgb", r["trace"] == original["trace"],
                  "score", r["result"] == original["result"],
                  round(r["wall_s"], 2), round(time.monotonic()-t, 1), flush=True)


if __name__ == "__main__":
    main()
