"""Run minimal.py and independently measure its 10 s and 20 s horizons."""
from contextlib import chdir
from hashlib import sha256
import argparse
import gzip
import json
from pathlib import Path
from runpy import run_path

import numpy as np
import mujoco

from pack_scene import INPUT_DIGEST, OUT, PIN


def load_inputs(root):
    digest = sha256()
    with gzip.open(OUT/'scene.bin', 'rb') as stream:
        manifest = json.loads(stream.readline())
        for name in ['LICENSE', 'minimal.py', *(x[0] for x in manifest['files'])]:
            src = (root/name).resolve()
            assert root in src.parents
            data = src.read_bytes()
            digest.update(name.encode()+b'\0'+sha256(data).digest())
            if name not in ('minimal.py', 'LICENSE'):
                assert data == stream.read(len(data))
        assert stream.read() == b''
        if digest.hexdigest() != INPUT_DIGEST:
            raise ValueError('Expected Revo3 checkout at ' + PIN)
    source = (root/'minimal.py').read_text().splitlines()
    assert source[1]+'\n'+source[-2].strip() == manifest['policy']
    return source[-2].strip()


def run(root, dot=False):
    line = load_inputs(root)
    if dot:
        assert line.count('7,;') == 1 and ord(',') ^ ord('.') == 2
        line = line.replace('7,;', '7.;')
    frames = []
    contact_steps = []
    original_step = mujoco.mj_step

    def record(m, d):
        original_step(m, d)
        assert not d.warning.number.any()
        sphere = m.geom('ball_geom').id
        contact_steps.append(any(c.dist <= 0 and sphere in c.geom and
                                 all(m.geom_bodyid[g] for g in c.geom) for c in d.contact))
        axis = d.xmat[-1, 6:]
        omega = d.qvel[24:27]
        rate = float(axis @ omega) / (2 * np.pi)
        frames.append(np.array([d.time, *d.ctrl, *d.qpos, *d.qvel, rate]))

    with chdir(root):
        mujoco.mj_step = record
        try:
            if dot:
                m = mujoco.MjModel.from_xml_path('revo3_ball_scene.xml')
                assert 'thumb' in m.actuator(5).name.lower()
                state = dict(vars(np), m=m, d=mujoco.MjData(m))
                assignment = compile(line, 'thumb_trial', 'exec')
                for _ in range(5000):
                    exec(assignment, state)
                    record(m, state['d'])
            else:
                state = run_path('minimal.py')
        finally:
            mujoco.mj_step = original_step
    assert len(frames) == 5000
    assert state['m'].opt.timestep == .002
    assert state['m'].nq == 28 and state['m'].nv == 27
    if dot:
        assert contact_steps == [False]*26+[True]*4974
        print('Steps with ball-hand contact', sum(contact_steps))
        return np.asarray(frames, dtype='<f8')
    # Keep the same state and expression for the additional 10 seconds
    # in the 20-second measurement described in the author's README.
    assignment = compile(line, 'minimal.py', 'exec')
    for _ in range(5000):
        exec(assignment, state)
        record(state['m'], state['d'])
    rows = np.asarray(frames, dtype='<f8')
    assert rows.shape == (10000, 78)
    print('Steps with ball-hand contact', sum(contact_steps[:5000]), sum(contact_steps))
    assert contact_steps == [False]*26+[True]*9974
    return rows


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--dot', action='store_true', help='Run the one-bit thumb comparison for 10 s')
    args = parser.parse_args()
    assert (mujoco.__version__, np.__version__) == ('3.15.0', '2.2.6')
    result = run(args.checkout.resolve(), args.dot)
    for n in range(5000, len(result)+1, 5000):
        print(n, result[:n, -1].sum()*.002, result[:n, 45].min(), result[:n, 45].max())
    core = np.ascontiguousarray(result[:, :77])
    print('time, controls, positions, velocities', sha256(core.tobytes()).hexdigest())
    result.tofile(args.output)
