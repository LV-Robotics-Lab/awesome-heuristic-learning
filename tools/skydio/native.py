"""Run the 236-byte X2 controller and save an independent numeric reference."""
import argparse
import hashlib
import json
import math
from pathlib import Path

import mujoco as mj
import numpy as np

SRC = "https://x.com/RandytheReal/status/2138573108189507783"
POLICY = "994f5601bf3acabfb483095bbb5c9842941082e2464fa3ac27069eac2004ae6f"
MODEL = Path(__file__).resolve().parents[2] / 'docs/lab/skydio/model'
TICKS = 1200


def reference(d):
    """Equivalent equations. Names describe the contributions before clipping."""
    x, y, z, qw, qx, qy, qz = d.qpos
    vx, vy, vz, wx, wy, wz = d.qvel
    phase = round(d.time * 100) % 300
    lift = 3.25 + 6 * (1 - z) - 3 * vz
    yaw = wz + 3 * qw * qz
    roll = 4 * vy + 4 * y - 30 * qw * qx - 2 * wx
    if 40 <= phase < 55:
        pitch = 9
    elif 55 <= phase < 80:
        lift = pitch = 0
    else:
        pitch = -30 * qw * qy - 2 * wy - 4 * vx - 4 * x
    return [lift - roll + pitch + yaw, lift + roll + pitch - yaw,
            lift + roll - pitch + yaw, lift - roll - pitch - yaw]


def run(m, height, policy):
    d = mj.MjData(m)
    if height == 30:
        mj.mj_resetDataKeyframe(m, d, 0)
    elif height == 100:
        d.qpos[2] = 1
    assert d.qpos[2] == height / 100
    rows = []
    turns = previous = contacts = 0
    cycles = []
    for step in range(TICKS):
        inputs = np.r_[d.time, d.qpos, d.qvel]
        cmd = reference(d)
        if policy:
            exec(policy, {'d': d, '__builtins__': {'round': round}})
            np.testing.assert_array_equal(d.ctrl, cmd)
        else:
            d.ctrl[:] = cmd
        mj.mj_step(m, d)
        np.testing.assert_array_equal(d.actuator_force, np.clip(d.ctrl, 0., 13.))
        contacts += d.ncon
        qw, qx, qy, qz = d.qpos[3:7]
        angle = math.atan2(2 * (qw * qy - qx * qz), 1 - 2 * (qy*qy + qz*qz))
        turns += math.remainder(angle - previous, math.tau) / math.tau
        previous = angle
        rows.append(np.r_[inputs, cmd, d.actuator_force, d.qpos, d.qvel, turns, d.ncon])
        if (step + 1) % 300 == 0:
            tilt = math.degrees(math.acos(np.clip(1 - 2*(qx*qx + qy*qy), -1, 1)))
            cycles.append(dict(step=step+1, rotations=turns, height_m=d.qpos[2], tilt_deg=tilt,
                               speed_m_s=float(np.linalg.norm(d.qvel[:3])), contacts=contacts))
            assert not contacts and abs(turns-len(cycles))<0.02 and abs(d.qpos[2]-1)<0.05 and tilt<5
    return np.array(rows, dtype='<f8'), cycles


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('--source', type=Path, help='Local original eight-line Python fragment with trailing LF')
    args = parser.parse_args()
    policy = None
    if args.source:
        raw = args.source.read_bytes()
        if len(raw) != 236 or hashlib.sha256(raw).hexdigest() != POLICY:
            raise ValueError('Expected the eight lines from '+SRC)
        policy = compile(raw, 'policy.py', 'exec')
    model = mj.MjModel.from_xml_path(str(MODEL / 'scene.xml'))
    assert model.opt.timestep == .01 and model.nu == 4 and model.nq == 7 and model.nv == 6
    args.output.mkdir(exist_ok=True, parents=True)
    report = dict(source=SRC, digest=POLICY, original_checked=bool(policy),
                  mujoco=mj.__version__, numpy=np.__version__, dt_s=model.opt.timestep, runs={})
    for cm in (10, 30, 100):
        rows, cycles = run(model, cm, policy)
        assert rows.shape == (1200, 37)
        rows.tofile(args.output / f'flight-{cm}.f64')
        report['runs'][cm] = dict(cycles=cycles,
            peak_height_m=float(max(rows[:, 24])),sha256=hashlib.sha256(rows.tobytes()).hexdigest())
        print(cm, cycles[-1])
    (args.output / 'native.json').write_text(json.dumps(report, indent=2)+'\n')


if __name__=='__main__':
    main()
