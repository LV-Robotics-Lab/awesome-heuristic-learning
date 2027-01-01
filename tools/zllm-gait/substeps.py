"""Instrument an original Native exchange with the optical channel off.

The regular trial keeps only every eighth mechanical pose. This temporary
diagnostic reads qpos and qvel after each 0.5 ms advance. It also verifies
that subdividing the call leaves official end-of-cycle arrays untouched.
"""
import argparse
from pathlib import Path
import contextlib
import sys
import numpy as np
import scene


def sample(root, work, out, case, drive):
    run = scene.bind(root, work)
    from communication.bridge import Native
    course, gait, seed = scene.PRESETS[case]
    layout, terrain, cfg = scene.description(course, gait, seed)
    assert course == "flat"
    with contextlib.redirect_stdout(sys.stderr):
        official = run.trial(out / "regular", "native", seed, drive, terrain=layout, gait=gait,
                             camera="off", camera_hz=25)
    n = official["control_frames"]
    assert not official["demo_dirty"] and official["policy_id"]
    params = cfg["params"]
    assert params == official["settings"]
    ref = run.motion(cfg["mode"])
    assets = run.fetch(run.WORK / "src/berkeley")
    m, d, idx = run.initialize(assets, params, ref, terrain, camera=True)
    ctl = Native(run.WORK, ref, cfg["mode"], camera="off")
    plant = run.Instruments(params, m, d, idx, drive == "electric", seed, ref, ctl.compass)
    rx = np.zeros((n, 160), np.uint32)
    tx = np.zeros((n, 48, 3), np.uint32)
    command = np.empty(66, np.float32)
    obs = np.zeros(85, np.float32)
    due = np.empty((22, 2), np.uint64)
    poses = np.empty((n*8, m.nq+m.nv+m.nu))
    # Optional first 8 control periods of true transducer inputs for the
    # same-speed, same-torque drive test. Never copied out of this temp dir.
    launch = np.empty((64, 4, 22))
    assert (m.nq, m.nv, m.nu) == (29, 28, 22)
    with np.load(out / "regular/trace.npz") as z:
        q, report, sent, torque = [z[k] for k in ("qpos", "report", "can_tx", "torque")]
    for i in range(n):
        now = ctl.elapsed_ns
        plant.measure(now, rx[i])
        _, _, delay = ctl.exchange(i, rx[i], tx[i], obs)
        assert not delay
        plant.dispatch(tx[i], command, now, delay, due)
        for j in range(8):
            plant.advance(now + (j+1)*500_000)
            poses[8*i+j] = np.concatenate((d.qpos, d.qvel, d.ctrl))
            if 8*i+j < len(launch):
                launch[8*i+j] = (plant.q, plant.dq, plant.telemetry["torque"],
                                 plant.telemetry["actual"])
    for test, original in [
        (poses[7::8,:29], q),
        (poses[7::8,57:][:,idx], torque),
        (rx, report), (tx, sent)
    ]:
        if test.tobytes() != original.tobytes():
            raise ValueError("The shorter calls changed the original trial")
    if drive == "electric":
        home = ref.home if hasattr(ref, "home") else ref[0]
        np.concatenate(([params["voltage"], params["resistance_scale"]], home[:22],
                        plant.bias, launch.ravel())).astype("<f8").tofile(out/"launch.bin")
    rx.tofile(out / "rx.bin")
    tx.tofile(out / "tx.bin")
    poses.tofile(out / "pose.bin")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for arg in ["zllm", "work", "temp"]:
        p.add_argument(arg, type=Path)
    p.add_argument("case", type=int, choices=[1,2,3])
    p.add_argument("drive", choices=["electric","ideal"])
    args = p.parse_args()
    sample(args.zllm.resolve(),args.work.resolve(),args.temp,args.case,args.drive)
