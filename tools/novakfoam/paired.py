"""Evaluate the policy at native observation times only. No physics in this check."""
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
import zlib

import cv2
import numpy as np

sys.path.insert(0, str(Path.cwd()))
import policy

calib = json.loads(Path('calib_sim.json').read_text())


def compare(description, read):
    cfg = json.loads(description)
    result, frames = cfg['result'], cfg['timeline']
    log = result['moves_log']
    session = policy.PolicySession(calib)
    cached = {}
    summary = dict(seed=result['seed'], frames=len(frames), identical=0, detected=0, matched=0,
                   steps=len(log), plans=[], max_mm=0., max_deg=0., waypoints=[], first=None)
    for idx, row in enumerate(frames):
        key = row['frame']
        if key not in cached:
            pixels = zlib.decompress(read(key))
            assert sha256(pixels).hexdigest() == key
            bgr = np.frombuffer(pixels, np.uint8).reshape(720, 1280, 3)
            cached[key] = policy.detect_letters(bgr, calib)
        actual, expected = cached[key], row['detected']
        summary['identical'] += int(expected == actual)
        summary['detected'] += int(set(actual) == set(expected))
        for label in set(actual) & set(expected):
            a, b = actual[label], expected[label]
            summary['max_mm'] = max(summary['max_mm'], math.hypot(a['x'] - b['x'], a['y'] - b['y']))
            summary['max_deg'] = max(summary['max_deg'], abs(policy.wrap_deg(a['yaw'] - b['yaw'])))
        if idx >= len(frames) - 2:
            continue
        if idx % 2 == 0:
            before = actual
            plan = session.next_move(before)
            action = [plan.label, plan.grasp_idx, plan.is_staging] if plan else None
            summary['plans'].append(action)
            target = None
            if idx // 2 < len(log):
                move = log[idx // 2]
                target = [move['label'], move['grasp_idx'], move['staging']]
            if action == target:
                summary['matched'] += 1
            elif summary['first'] is None:
                summary['first'] = [1 + idx // 2, target, action]
            if plan:
                poses = policy.move_waypoints(plan, session._effective_calib())
                summary['waypoints'].append([q.tolist() for _, q, _ in poses])
            else:
                summary['waypoints'].append([])
        elif plan:
            b, a = before.get(plan.label), actual.get(plan.label)
            travel = math.hypot(a['x'] - b['x'], a['y'] - b['y']) if (b and a) else 0.
            session.observe_after_move(plan, before, actual, holding_ok=travel >= 5.)
    summary['unique'] = len(cached)
    return json.dumps(summary, default=lambda x: x.tolist(), allow_nan=False)


if __name__ == '__main__':
    for folder in sorted(Path(sys.argv[1]).glob('*/inputs.json')):
        data = compare(folder.read_text(), lambda key: (folder.parent / (key + '.z')).read_bytes())
        (folder.parent / 'native.json').write_text(data)
        r = json.loads(data)
        assert r['first'] is None and r['identical'] == r['frames']
