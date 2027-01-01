"""Native closed-loop estimation and planning on the exact sensor packets captured by twin.mjs."""
import argparse
import gzip
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from native import load_module, mujoco, np


def compare(file, packet, clip, agent):
    ref = clip(file)
    sent = packet[:, -31:]
    errors = []
    for k in range(len(sent)):
        sensors = packet[k, :72 if k == 0 else 288].reshape(-1, 72)
        gyro, accel, quat, enc, rate = np.split(sensors, (3, 6, 10, 41), 1)
        obs = SimpleNamespace(step=k, issued=sent[:k].copy(), gyro=gyro, accel=accel, quat=quat,
                              joint_pos=enc, joint_vel=rate)
        window = ref.window(k, min(len(ref), k+51))
        if not k:
            agent.reset(None, window)
        raw = agent.act(obs, window)
        errors.append(np.abs(raw[:29] - sent[k, :29]))
    x = np.asarray(errors)
    assert x.shape == (len(packet), 29) and np.isfinite(x).all()
    step, joint = map(int, np.unravel_index(x.argmax(),x.shape))
    return dict(count=x.size, step=step, joint=joint, guards=agent.guards, first=float(x[0].max()), p50=float(np.median(x)), p99=float(np.quantile(x, .99)),
                maximum=float(x.max()), rms=float(np.sqrt(np.mean(x**2))), faults=int(agent.planner.faults))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('root', type=Path)
    p.add_argument('browser_results', type=Path)
    p.add_argument('inputs', type=Path)
    opt = p.parse_args()
    root = opt.root.resolve()
    assert mujoco.__version__ == '3.11.0'
    sys.path.insert(0, str(root))
    from cbwbt import motion, plant
    with TemporaryDirectory() as tmp:
        agent = load_module(root, Path(tmp), False).Controller(plant.build())
        for line in opt.browser_results.read_text().splitlines():
            row = json.loads(line)
            assert row['clock'] == 'full'
            key = '{clip}-{condition}-{seed}'.format(**row)
            buf = gzip.decompress((opt.inputs / (key + '.input.gz')).read_bytes())
            packet = np.frombuffer(buf, dtype='<f8').reshape(row['steps'], 319)
            result = compare(root/'examples'/(row['clip']+'.npz'), packet, motion.load, agent)
            print(json.dumps(dict(trial=key, **result)), flush=True)


if __name__ == '__main__':
    main()
