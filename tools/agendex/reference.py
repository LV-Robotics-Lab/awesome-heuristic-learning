"""Capture native validation outside the site, with optional static asset export."""
import argparse
from collections import Counter
import gzip
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import types
from unittest.mock import patch

import mujoco as mj
import numpy as np
import scipy
import trimesh

CELL = "XHand.xArm7.Table.Vertical"
INDICES = (20000, 20001)
MODULES = ("policy.py", "arm.py", "pads.py", "features.py", "profiles.py",
           "preview.py", "clouds.py", "tri.json", "a055.json")


def serialize(value):
    if isinstance(value, np.ndarray):
        return value.tolist()
    if isinstance(value, np.generic):
        return value.item()
    raise TypeError(type(value))


def encoded(value):
    return json.dumps(value, default=serialize, allow_nan=False, separators=(",", ":"))


def packed(path, data, level=9):
    # Use the portable gzip OS marker on Python 3.12 as well as 3.13+.
    b = gzip.compress(data, compresslevel=level, mtime=0)
    path.write_bytes(b[:9] + b"\xff" + b[10:])


def write_visual(out, source, model, rigs):
    """Use the visual mesh at the same URDF link frame as each physics body."""
    chunks, entries = [], []
    dark, silver, ivory = "#313944", "#CFD7DD", "#FAFAF8"

    def add(body, label, mesh, color):
        if mesh is None:
            return
        mesh = mesh.copy()
        mesh.merge_vertices()
        assert max(mesh.faces.flat) < 65536
        vertices = np.asarray(mesh.vertices, dtype="<f4")
        faces = np.asarray(mesh.faces, dtype="<u2")
        entries.append(dict(i=model.body(body).id, body=body, label=label, color=color,
                            vertices=len(vertices), faces=len(faces)))
        chunks.extend([vertices.tobytes(), faces.tobytes()])

    for i, name in enumerate(rigs.chain("xArm7")[0]):
        add("base" if i == 0 else f"arm{i-1}", name, rigs.visual("xArm7", name),
            silver if i else dark)
    tool = np.asarray(rigs.MOUNTS["xArm7.Table.Vertical"]["tool"])
    transform = (tool @ np.linalg.inv(rigs.adapter("Vertical")) @
                 rigs.origin(rigs.joint("XHand", "xhand_xarm_mount_base_joint")))
    mount = rigs.visual("XHand", "xhand_xarm_90_degree_mount").copy()
    add("arm6", "wrist mount", mount.apply_transform(transform), dark)
    for i, name in enumerate(rigs.open_hand("XHand")[0]):
        pad = any(k in name.lower() for k in ("tip", "finger_pad", "rubber", "tactile", "back", "sensor"))
        add(f"digit{i}", name, rigs.visual("XHand", name), dark if pad else ivory)
    mug = source / "assets/sample_objects/meshes/mug.stl"
    add("target", "mug", trimesh.load_mesh(mug), "#FA6129")
    add("world", "table", rigs.bench("Table")[0], "#435053")
    assert len(entries) == 41
    (out / "visual.json").write_text(encoded(entries))
    packed(out / "visual.bin", b"".join(chunks), 4)


def capture(source, exp, index, out, export):
    from cloud_grasp import profiles, policy, arm
    from simulation import rigs, objects, rollout
    from simulation.criterion import LIFT_M, SAMPLES

    mug = source / "assets/sample_objects/mug.urdf"
    cfg = profiles.program("shared", CELL)
    obj = objects.prepare(mug, index)
    rig = rigs.build(CELL)
    frames, samples, lines, calls = [], [], [], []
    trial = {}
    model_compile, enable = rollout.compile_model, rollout.enable_interdigit
    to_string, make_data = rollout.ET.tostring, mj.MjData
    original_count = rollout.consecutive
    manifest = dict(name=CELL, profile="shared", version=mj.__version__,
                    joint_names=rig["joint_names"], home=rig["home"], rate=120,
                    steps=480, settle=960, substeps=4, threshold_m=LIFT_M, threshold_samples=SAMPLES)

    def save_xml(element, *args, **kwargs):
        xml = to_string(element, *args, **kwargs)
        if element.tag == "mujoco":
            trial["xml"] = xml
        return xml

    def compile_scene(*args, **kwargs):
        with patch.object(rollout.ET, "tostring", save_xml):
            m, addr, target, first = model_compile(*args, **kwargs)
        manifest.update(target=target, first=first, addr=addr, nu=m.nu, nq=m.nq,
                        nbody=m.nbody, ngeom=m.ngeom)
        trial["model"] = m
        return m, addr, target, first

    def collision_masks(model, first, spec):
        enable(model, first, spec)
        manifest["regions"] = [f for f, _ in rollout.regions(spec)]
        keys = ("geom_contype", "geom_conaffinity", "body_contype", "body_conaffinity")
        manifest["masks"] = {k: getattr(model, k).copy() for k in keys}

    def capture_data(model):
        data = make_data(model)
        if model is trial["model"]:
            trial["data"] = data
        return data

    def count(previous, height_m, held):
        value = original_count(previous, height_m, held)
        samples.append(dict(lift_m=height_m, touch=held, count=value))
        return value

    def controller(robot, program):
        trial["controller"] = c = policy.Controller(robot, program)
        return c

    mon, tool = sys.monitoring, sys.monitoring.PROFILER_ID
    mon.use_tool_id(tool, "AgenDexGrasp native comparison")
    step_code = policy.Controller.step.__code__
    hooks = {f.__code__ for obj_ in (policy.Controller, arm.Arm, policy)
             for f in vars(obj_).values() if isinstance(f, types.FunctionType)}

    def entered(code, offset):
        frame, stack = sys._getframe(1), []
        while frame and frame.f_code in hooks:
            stack.append(frame.f_code.co_qualname)
            if frame.f_code is step_code:
                calls.append(" › ".join(reversed(stack)))
                break
            frame = frame.f_back

    def observe(t, cloud, environment, q, u):
        d, c = trial["data"], trial["controller"]
        target = manifest["target"]
        frames.append(dict(t=t, sec=d.time, q=q.copy(), u=u.copy(), pos=d.xpos[target].copy(),
                           rot=d.xmat[target].copy(), cloud_mean=cloud.mean(0, dtype=float),
                           control=dict(gain=c.gain, initial_gain=c.initial_gain,
                                        motion_mm=c.motion * 1000, applied=c.applied.copy(),
                                        lines=lines.copy()), calls=calls.copy()))
        lines.clear()
        calls.clear()

    mon.register_callback(tool, mon.events.PY_START, entered)
    mon.register_callback(tool, mon.events.LINE, lambda code, n: lines.append(n))
    for code in hooks:
        mon.set_local_events(tool, code, mon.events.PY_START |
                             (mon.events.LINE if code is step_code else 0))
    try:
        with patch.multiple(rollout, compile_model=compile_scene, enable_interdigit=collision_masks,
                            consecutive=count, Controller=controller), patch.object(mj, "MjData", capture_data):
            ((best, feasible),) = rollout.run(rig, obj, [cfg], observe)
    finally:
        for code in hooks:
            mon.set_local_events(tool, code, 0)
        mon.register_callback(tool, mon.events.PY_START, None)
        mon.register_callback(tool, mon.events.LINE, None)
        mon.free_tool_id(tool)
    for frame, sample in zip(frames, samples, strict=True):
        frame.update(sample)
    assert len(frames) == 481 and best == max(f["count"] for f in frames)

    # Repeat via the authors' entry point with no instrumentation or edits.
    with TemporaryDirectory() as tmp:
        npz = Path(tmp) / "official.npz"
        subprocess.run([sys.executable, "-B", "simulate.py", CELL, str(mug), "--index",
                        str(index), "--save", str(npz)], cwd=exp, check=True)
        with np.load(npz) as official:
            np.testing.assert_array_equal(official["joint_names"], rig["joint_names"])
            np.testing.assert_array_equal(official["environment_xyz_m"], rig["cloud"])
            for name, key in [("q_rad", "q"), ("reference_rad", "u")]:
                np.testing.assert_array_equal(official[name], [f[key] for f in frames])
            means = official["object_xyz_m"].mean(1, dtype=float)
            np.testing.assert_array_equal(means, [f["cloud_mean"] for f in frames])

    versions = dict(python=platform.python_version(), architecture=platform.machine(),
                    numpy=np.__version__, scipy=scipy.__version__, mujoco=mj.__version__,
                    trimesh=trimesh.__version__)
    result = dict(best=best, success=best >= SAMPLES, feasible=feasible,
                  report=trial["controller"].report(), warnings=sum(trial["data"].warning.number))
    (out / f"native-{index}.json").write_text(encoded(dict(index=index, frames=frames,
        result=result, versions=versions, official_q_u_and_cloud_means_equal=True)))
    print(index, best, Counter(c for f in frames for c in f["calls"])["Controller.step"], "step calls")

    if export:
        inputs = export / "inputs"
        inputs.mkdir(parents=True, exist_ok=True)
        if index == INDICES[0]:
            (inputs / "manifest.json").write_text(json.dumps(manifest, default=serialize, indent=2) + "\n")
            rig_keys = ("base", "offsets", "axes", "limits", "home", "tool", "nodes", "hl")
            (inputs / "robot.json").write_text(encoded({k: rig[k] for k in rig_keys}))
            rig["cloud"].astype("<f4").tofile(inputs / "env.bin")
            write_visual(export, source, trial["model"], rigs)
        else:
            assert json.loads((inputs / "manifest.json").read_text()) == json.loads(encoded(manifest))
        packed(inputs / f"scene-{index}.bin", trial["xml"].encode())
        obj["cloud"].astype("<f4").tofile(inputs / f"local-{index}.bin")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("upstream", type=Path)
    parser.add_argument("results", type=Path)
    parser.add_argument("--export", type=Path, help="Build static inputs here")
    args = parser.parse_args()
    source = args.upstream.resolve()
    exp = source / "experiments/cross_embodiment"
    os.environ["AG_ROBOTS_ROOT"] = str(source / "assets/robots")
    sys.path.insert(0, str(exp))
    args.results.mkdir(exist_ok=True, parents=True)
    if args.export:
        dest = args.export / "cloud_grasp"
        dest.mkdir(exist_ok=True, parents=True)
        for module in MODULES:
            shutil.copyfile(exp / "cloud_grasp" / module, dest / module)
        shutil.copyfile(exp / "simulation/criterion.py", args.export / "criterion.py")
        shutil.copyfile(source / "LICENSE", args.export / "LICENSE-AgenDexGrasp.txt")
    for index in INDICES:
        capture(source, exp, index, args.results, args.export)


if __name__ == "__main__":
    main()
