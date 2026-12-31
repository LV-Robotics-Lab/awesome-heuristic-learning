"""Measure pinned public ELF3 programs with native Python. No web assets are created."""
import argparse
import hashlib
import json
import sys
import time
from pathlib import Path
from unittest.mock import patch

import mujoco as mj
import numpy as np

BASE = Path(__file__).resolve().parents[2]
PINS = json.loads((BASE / 'docs/lab/elf3/pins.json').read_text())


def verify(root):
    for path, spec in (PINS['files'] | PINS['evidence']).items():
        data = (root / path).read_bytes()
        if len(data) != spec[0] or hashlib.sha256(data).hexdigest() != spec[1]:
            raise ValueError('Expected pinned source at ' + path)


def run(opts):
    assert mj.__version__ == '3.11.0' and np.__version__ == '1.26.4'
    root = opts.checkout.resolve()
    verify(root)
    sys.path.insert(0, str(root))
    from eval import gate_a
    from policy.heuristic_walk import HeuristicWalk
    import magic
    report = json.loads((root / 'reports/scorecard.json').read_text())
    output = opts.out
    output.mkdir(exist_ok=True, parents=True)
    stamp = gate_a.identity()
    assert stamp['suite_sha256'] == report['runs']['gate_a']['suite_sha256']
    assert stamp['policy_sha256'] == report['policy_sha256']
    print(sys.version.split()[0], np.__version__, mj.__version__, stamp['suite_sha256'])
    (output / 'identity.json').write_text(json.dumps(stamp, indent=2) + '\n')
    which = 'gate_a'
    published = report['runs'][which]['cases']
    cases = [gate_a.scenario(i) for i in range(len(gate_a.CASES))]
    step2, policy = mj.mj_step2, HeuristicWalk.step
    compared = 0
    peak = 0.

    # Capture outgoing integration states. The paired call sees the very same
    # delayed observation and has its own controller memory.
    def motor(model, data):
        if not first:
            pads = [model.geom(f"{side}_foot{j}_collision").id for side in "lr" for j in range(1,8)]
            floor = model.geom("sim_floor").id
            gap = (data.geom_xpos[pads, 2]-data.geom_xpos[floor, 2]-model.geom_size[pads, 0]
                   - model.geom_size[pads, 1]*np.abs(data.geom_xmat[pads, 8]))
            first.update(ncon=int(data.ncon), gap_m=float(gap.min()))
        step2(model, data)
        if rows is not None:
            rows.write(data.qpos.tobytes())
            rows.write(data.qvel.tobytes())
            rows.write(data.ctrl.tobytes())

    def paired(self, obs, cmd, dt):
        nonlocal compared, peak
        t = self.elapsed
        packet = policy(self, obs, cmd, dt)
        other = magic.f(t, *cmd, obs.quat, obs.gyro, obs.accel, obs.q, obs.dq, obs.q_ref, dt)
        actual = (*packet, self.tau_ff)
        if packets is not None:
            fields = (*obs.quat, *obs.gyro, *obs.accel, *obs.q, *obs.dq, *obs.q_ref, *cmd,
                      *actual[0], *actual[1], *actual[2], *actual[3])
            packets.write(np.asarray(fields, dtype='<f8').tobytes())
        if other != actual:
            peak = max(peak, float(np.max(np.abs(np.asarray(other) - np.asarray(actual)))))
        compared += 1
        return packet

    results = []
    started = time.monotonic()
    for i, (scene, paper) in enumerate(zip(cases, published, strict=True)):
        if opts.index and opts.index != i + 1:
            continue
        assert paper['seed'] == scene.seed
        compared, peak = 0, 0.
        first = {}
        dest = output / f'{which}-{i+1}.f64'
        rows = None if opts.summary else dest.open('wb')
        packets = None if opts.summary else dest.with_suffix('.sensors').open('wb')
        try:
            with patch.object(mj, 'mj_step2', motor), patch.object(HeuristicWalk, 'step', paired):
                result = gate_a.measure((i, 500, {}, None))
        finally:
            if rows is not None:
                rows.close()
                packets.close()
        controls = round(result['elapsed_s'] * 500)
        assert compared == controls and peak == 0
        if rows is not None:
            assert dest.with_suffix('.sensors').stat().st_size == 230 * controls * 8
            assert dest.stat().st_size == 2 * controls * 106 * 8
        row = {k: result[k] for k in ('name', 'seed', 'passed', 'complete', 'reasons', 'elapsed_s',
                'peak_tilt_deg', 'motor_peak_rad_s', 'min_width_m', 'min_knee_m', 'force_n', 'steady_min_width', 'ankle_fraction')}
        row.update(first=first, index=i+1, calls=compared, magic_max=peak, upstream_pass=paper['passed'],
                   upstream_reasons=paper['reasons'], suite=which)
        results.append(row)
        print(i+1, scene.name, scene.seed, result['passed'], result['reasons'],
              'agree', result['passed'] == paper['passed'], round(time.monotonic()-started, 2), flush=True)
    (output / (which + '.json')).write_text(json.dumps(results, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--index', type=int)
    parser.add_argument('--summary', action='store_true')
    run(parser.parse_args())
