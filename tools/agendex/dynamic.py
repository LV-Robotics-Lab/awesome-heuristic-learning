"""Export raw dynamic inputs and compare the original evaluator with an observed run."""
import argparse
from dataclasses import asdict
import json
import os
from pathlib import Path
import platform
import shutil
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

import mujoco as mj
import numpy as np
import scipy
import trimesh

from reference import INDICES, encoded, packed

LAB = Path(__file__).resolve().parents[2] / "docs/lab/agendex"
MODULES = ("candidate4.py", "candidate4.json", "episode.py", "scene.py")
KINDS = ("belt", "bowl")


def official(exp, mug, index):
    # No probes in this process. Retain the exact aggregate returned for each scene.
    with TemporaryDirectory() as tmp:
        out = Path(tmp) / "original.jsonl"
        subprocess.run([sys.executable, "-B", "-m", "dynamic_grasping.evaluate",
                        "--object", str(mug), "--index", str(index), "--hand", "XHand",
                        "--workers", "1", "--output", str(out)], cwd=exp, check=True)
        rows = [json.loads(line) for line in out.read_text().splitlines()]
    assert [r["scene"] for r in rows] == list(KINDS)
    return rows


def export_input(path, index, seed, world, spec, xml):
    """Store MJCF, hand masks, the sensor's stationary support cloud and its display mesh."""
    from dynamic_grasping.scene import deck
    from simulation import rollout
    m, kind, g = world.m, world.kind, world.layout
    mesh = deck(kind, g).copy()
    asset = LAB / "inputs"
    base = json.loads((asset / "manifest.json").read_text())
    assert world.cloud.astype("<f4").tobytes() == (asset / f"local-{index}.bin").read_bytes()
    assert (world.target, world.first) == (base["target"], base["first"])
    robot = {k: spec[k] for k in ("base", "offsets", "axes", "limits", "home", "tool", "nodes", "hl")}
    assert json.loads(encoded(robot)) == json.loads((asset / "robot.json").read_text())
    for x in json.loads((LAB / "visual.json").read_text()):
        assert m.body(x["body"]).id == x["i"]
    assert mesh.faces.max() < 65536
    masks = ("geom_contype", "geom_conaffinity", "body_contype", "body_conaffinity")
    drive = None
    if kind == "belt":
        joint = m.joint("drive")
        drive = dict(q=int(joint.qposadr[0]), v=int(joint.dofadr[0]), body=m.body("conveyor").id)
    meta = dict(kind=kind, layout=asdict(g), index=index, seed=seed, drive=drive,
                version=mj.__version__, xml=xml, addr=world.addr,
                target=world.target, first=world.first, nu=m.nu, nq=m.nq,
                nbody=m.nbody, ngeom=m.ngeom, nverts=len(mesh.vertices), nfaces=len(mesh.faces),
                masks={key: getattr(m, key) for key in masks},
                regions=[f for f, _ in rollout.regions(spec)])
    header = encoded(meta).encode()
    chunks = (struct.pack("<I", len(header)), header, world.env.astype("<f4").tobytes(),
              mesh.vertices.astype("<f4").tobytes(), mesh.faces.astype("<u2").tobytes())
    packed(path / f"{kind}-{index}.bin", b"".join(chunks))


def capture(row, obj, dest, export):
    from dynamic_grasping import episode, scene
    from simulation import rollout
    from live import Live
    index, seed, kind = row["index"], row["seed"], row["scene"]
    assert seed == 202612200 + index and row["hand"] == "XHand"
    layout = scene.sample_layout(seed)
    frames, scans, wait, calls, model = [], [], [], [], {}
    make, build, count, tostring = episode.create, episode.Scene, episode.consecutive, rollout.ET.tostring

    def xml(element, *args, **kwargs):
        raw = tostring(element, *args, **kwargs)
        if element.tag == "mujoco":
            model["xml"] = raw
        return raw

    def scene_factory(spec, *args):
        model["spec"] = spec
        with patch.object(rollout.ET, "tostring", xml):
            w = build(spec, *args)
        model["world"] = w
        return w

    def observe():
        w = model["world"]
        return dict(sec=w.d.time, pos=w.d.xpos[w.target].copy(), rot=w.d.xmat[w.target].copy())

    def counted(previous, height, contact):
        result = count(previous, height, contact)
        frames[-1].update(lift_m=height, touch=contact, count=result)
        return result

    class Probe:
        def __init__(self, hand, spec):
            model["policy"] = self.ctrl = make(hand, spec)

        def ready(self, points, env):
            calls.clear()
            mon.clear()
            ready = self.ctrl.ready(points, env)
            scans.append(dict(**observe(), ready=ready, cloud_mean=points.mean(0, dtype=float),
                              control=mon.status(self.ctrl), calls=["Dynamic.ready", *calls]))
            model["waiting"] = not ready
            return ready

        def step(self, t, points, env, q):
            mon.clear()
            calls.clear()
            u = self.ctrl.step(t, points, env, q)
            frames.append(dict(**observe(), t=t, q=q.copy(), u=u.copy(),
                               cloud_mean=points.mean(0, dtype=float),
                               control=mon.status(self.ctrl, t), calls=["Dynamic.step", *calls]))
            return u

    def snapshot(world):
        if model["waiting"]:
            wait.append(observe())

    mon = Live(lambda root, path: calls.append(root + " › " + path))
    try:
        with (patch.multiple(episode, Scene=scene_factory, consecutive=counted),
              patch.object(episode, "create", Probe)):
            result = episode.run("XHand", kind, obj, layout, snapshot)
    finally:
        mon.close()
    assert asdict(result) == {k: row[k] for k in asdict(result)}
    assert len(frames) == 481 and len(wait) == result.wait_frames and len(scans) == 1 + len(wait) // 4
    assert result.longest_hold == max(f["count"] for f in frames)
    assert len([r for r in scans if r["ready"]]) == 1 and scans[-1]["ready"]
    w, policy = model["world"], model["policy"]
    versions = dict(python=platform.python_version(), architecture=platform.machine(), numpy=np.__version__,
                    scipy=scipy.__version__, mujoco=mj.__version__, trimesh=trimesh.__version__)
    data = dict(index=index, seed=seed, kind=kind, layout=asdict(layout), versions=versions,
                official=row, wait=wait, scans=scans, frames=frames,
                result=dict(best=result.longest_hold, success=result.success, report=policy.report(),
                            waited=result.wait_frames, warnings=sum(w.d.warning.number), timeout=result.timeout))
    (dest / f"native-{kind}-{index}.json").write_text(encoded(data))
    if export:
        export_input(export, index, seed, w, model["spec"], model["xml"])
    print(kind, index, "wait", result.wait_frames, "best", result.longest_hold,
          "observations", len(scans), "estimated speed", policy.speed)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("upstream", type=Path)
    p.add_argument("results", type=Path)
    p.add_argument("--export", type=Path, help="Root of a rebuilt agendex folder")
    args = p.parse_args()
    source = args.upstream.resolve()
    exp = source / "experiments/cross_embodiment"
    mug = source / "assets/sample_objects/mug.urdf"
    os.environ["AG_ROBOTS_ROOT"] = str(source / "assets/robots")
    sys.path[:0] = [str(exp), str(LAB)]
    from dynamic_grasping.evaluate import load_object
    args.results.mkdir(exist_ok=True, parents=True)
    dest = args.export / "inputs" if args.export else None
    if dest:
        dest.mkdir(exist_ok=True, parents=True)
        package = args.export / "dynamic_grasping"
        package.mkdir(exist_ok=True)
        for f in MODULES:
            shutil.copyfile(exp / "dynamic_grasping" / f, package / f)
    for index in INDICES:
        rows = official(exp, mug, index)
        obj = load_object(mug, index)
        for row in rows:
            capture(row, obj, args.results, dest)


if __name__ == "__main__":
    main()
