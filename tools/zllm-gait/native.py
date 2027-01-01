"""Private test inputs. No traces, camera captures or controls go in docs/."""
import argparse
import contextlib
import hashlib
import importlib.util
import json
from pathlib import Path
import platform
import sys

import mujoco as mj
import numpy as np

import scene
from build_wasm import PINS, OUT


def sha(a):
    return hashlib.sha256(a.tobytes()).hexdigest()


def rescore(root, folder, options):
    # This second pass does not integrate the plant. Score the browser's
    # contacts and poses with the original CPython evaluator.
    spec = importlib.util.spec_from_file_location("host", OUT / "bridge.py")
    host = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(host)
    host.install(root / "demos/gait")
    h = host.start((folder / "configuration.json").read_text())
    rows = np.fromfile(folder / "computed.f64", "<f8").reshape(-1, h.shape[1])
    h[:len(rows)] = rows
    result = json.loads(host.finish(len(rows)))
    return dict(metrics=result["metrics"], calls=result["calls"],
                rhythm=json.loads(host.rhythm(len(rows))) if options.get("rhythm") else None)


def produce(root, work, options, folder, cached):
    run = scene.bind(root, work)
    from simulation.camera import schedule

    course, gait, seed = scene.PRESETS[options["case"]]
    layout, actual, params = scene.description(course, gait, seed)
    camera = options.get("camera", params["camera"])
    hz = options.get("fps", params["fps"])
    plant = options.get("plant", "electric")
    slot = options.get("slot", params["params"]["tx_phase_us"])
    trial = cached or folder / "native"
    if not cached:
        with contextlib.redirect_stdout(sys.stderr):
            report = run.trial(trial, "native", seed, plant, terrain=layout, gait=gait,
                               tx_phase_us=slot, camera=camera, camera_hz=hz)
    else:
        report = json.loads((trial / "result.json").read_text())
    assert report["git"] == PINS["zllm"] and not report["demo_dirty"]
    assert report["backend"] == "native" and report["seed"] == seed
    assert report["plant"] == plant and report["settings"]["tx_phase_us"] == slot
    assert report["mode"] == params["mode"] and report["terrain"] == params["terrain"]
    assert report["camera"] == camera and (camera == "off" or report["camera_hz"] == hz)
    n = report["control_frames"]
    assert report["mechanical_steps"] == n*8
    # Recreate the initial pose and all PRNG draws from the production classes.
    ref = run.motion(params["mode"])
    assets = run.fetch(run.WORK / "src/berkeley")
    model, data, idx = run.initialize(assets, report["settings"], ref, actual, camera=True)
    init = run.Instruments(report["settings"], model, data, idx, plant == "electric",
                           seed, ref, report["compass"])
    noise = np.concatenate(scene.random_values(init))
    noise.tofile(folder / "noise.f64")
    slots = np.empty(0, "<i4")
    if camera != "off":
        due, ready, lost = schedule(len(ref), report["camera_seed"], hz)
        slots = np.column_stack((due // 4000000, np.where(lost,-1,ready // 4000000))).astype("<i4")
    with np.load(trial / "trace.npz") as z, np.load(trial / "samples.npz") as samples:
        fields = {key:z[key] for key in
                  ("report","input","command","can_tx","qpos","torque","command_due_ns","applied_ns")}
        if "camera" in z:
            fields["camera"] = z["camera"]
        if "navigation" in z:
            fields["navigation"] = z["navigation"]
        fields["support"] = samples["support"].reshape(n, 8)
        assert not np.any(z["response_ns"]) and (z["clock_ns"] == np.arange(1,n+1)*4000000).all()
    offsets = {}
    with (folder / "trace.bin").open("wb") as f:
        for key, values in fields.items():
            values = values.reshape(n, -1)
            f.write(b"\0" * (-f.tell() % 8))
            offsets[key] = (f.tell(), values.dtype.str, values.shape[1])
            values.tofile(f)
    pictures = []
    if camera != "off":
        with np.load(trial / "camera.npz") as c:
            rgb, exposure, delivery = c["rgb"], c["exposure"], c["delivery"]
            assert np.all(exposure == slots[:len(rgb),0])
            expected = slots[:len(rgb),1]
            assert np.all(delivery == np.where(expected < n, expected, -1))
            for j in range(0,len(rgb),128):
                rgb[j:j+128].tofile(folder / f"eye-{j}.bin")
            pictures = np.column_stack((exposure,delivery)).tolist()
    rhythm = None
    if options.get("rhythm"):
        import scipy
        from reference.smoothness import walking_metrics
        cfg = run.CONFIG["task"]
        scale = np.sqrt(cfg["human_leg_m"] / cfg["robot_leg_m"])
        with np.load(trial / "trace.npz") as trace:
            rhythm = dict(scipy=scipy.__version__, summary=walking_metrics(
                trace, scale, automatic=params["mode"] in ("auto", "circuit")))
    keys = list(report)
    metrics = {k:report[k] for k in keys[keys.index("distance_m"):keys.index("evidence")]}
    return dict(name=params["name"], count=n, frames=len(ref), q0=data.qpos.tolist(), offsets=offsets,
                pictures=pictures, metrics=metrics, policy=report["policy_id"], rhythm=rhythm,
                seed=seed, noise=sha(noise), schedule=sha(slots), camera=camera, hz=hz,
                plant=plant, slot=slot, compass=bool(report["compass"]),
                native=f"CPython {platform.python_version()} · NumPy {np.__version__} · "
                       f"MuJoCo {mj.__version__} · {platform.system()} {platform.machine()}")


if __name__ == "__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("zllm",type=Path)
    ap.add_argument("work",type=Path)
    ap.add_argument("temp",type=Path)
    ap.add_argument("options",type=json.loads)
    ap.add_argument("--cached",type=Path)
    ap.add_argument("--score",action="store_true")
    a=ap.parse_args()
    if a.score:
        output=rescore(a.zllm.resolve(), a.temp, a.options)
        dest="score.json"
    else:
        output=produce(a.zllm.resolve(),a.work,a.options,a.temp,a.cached)
        dest="reference.json"
    (a.temp/dest).write_text(json.dumps(output,separators=(",",":"),allow_nan=False))
