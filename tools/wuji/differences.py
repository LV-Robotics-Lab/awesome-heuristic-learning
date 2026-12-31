"""Measure the size of native/browser discrepancies on the flagged rolls."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np

from native import check_inputs
from reference import run


def probe_case(path, native, browser):
    data = np.fromfile(path, dtype='<f8')
    assert data.shape == (3000 * 55,)
    states = data[:3000 * 53].reshape(-1, 53)
    contacts = data[3000 * 53:].reshape(-1, 2)
    assert browser['seed'] == native['seed']
    assert sha256(states.tobytes()).hexdigest() == browser['states']
    assert sha256(contacts.tobytes()).hexdigest() == browser['contacts']
    actual, touch = [], []

    def observe(d, mask, depth):
        actual.append(np.concatenate([d.qpos, d.qvel]))
        touch.append([mask, depth])

    result = run(native['name'], native['seed'], native['mode'], observe)
    for key in ('states', 'controls', 'contacts'):
        assert result[key] == native[key]
    delta = np.abs(np.asarray(actual) - states)
    gap = np.abs(np.asarray(touch) - contacts)

    def changed(a):
        indices = np.flatnonzero(a.any(axis=1))
        return dict(steps=len(indices), first=int(indices[0]) + 1 if len(indices) else None)

    return dict(program=native['name'], seed=native['seed'], mode=native['mode'],
                pair=native['number'], state=changed(delta), contact=changed(gap),
                max_joint_rad=float(delta[:, :20].max()),
                max_die_position_mm=float(np.linalg.norm(delta[:, 20:23], axis=1).max() * 1000),
                max_quaternion_component=float(delta[:, 23:27].max()),
                max_joint_rad_s=float(delta[:, 27:47].max()),
                max_linear_m_s=float(delta[:, 47:50].max()),
                max_angular_rad_s=float(delta[:, 50:].max()),
                changed_masks=int(np.count_nonzero(gap[:, 0])),
                max_penetration_mm=float(gap[:, 1].max() * 1000))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('checkout', type=Path)
    ap.add_argument('output', type=Path)
    args = ap.parse_args()
    check_inputs(args.checkout.resolve())
    folder = args.output
    records = json.loads((folder / 'native.json').read_text())['records']
    report = json.loads((folder / 'paired.json').read_text())
    flagged = []
    for block in report['results']:
        name, mode = block['name'], block['mode']
        hashes = block['different_step_digests']
        for pair in sorted(set(hashes['states'] + hashes['contacts'])):
            native = next(r for r in records if (r['name'], r['mode'], r['number']) == (name, mode, pair))
            browser = json.loads((folder / f'{name}-{mode}.json').read_text())['rows'][pair - 1]
            detail = probe_case(folder / f'{name}-{mode}-{pair}.bin', native, browser)
            print(detail)
            flagged.append(detail)
    report['trajectory_differences'] = flagged
    (folder / 'paired.json').write_text(json.dumps(report, allow_nan=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
