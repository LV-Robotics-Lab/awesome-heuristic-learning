"""Capture the native observations for a diagnostic independent of browser rendering.

Run from the experiment checkout with an empty output directory. No photographs
or reference decisions from this check are bundled into the interactive player.
"""
import hashlib
import json
import sys
import zlib
from pathlib import Path

import cv2

sys.path.insert(0, str(Path.cwd()))
import policy
import sim_env

cv2.setNumThreads(1)


def capture(seed, folder):
    timeline = []
    output = folder / str(seed)
    output.mkdir(exist_ok=True)
    original = policy.detect_letters

    def record(bgr, calib):
        found = original(bgr, calib)
        pixels = memoryview(bgr).cast('B')
        digest = hashlib.sha256(pixels).hexdigest()
        frame = output / (digest + '.z')
        if not frame.exists():
            frame.write_bytes(zlib.compress(pixels, 1))
        timeline.append(dict(frame=digest, detected=found))
        return found

    policy.detect_letters = record
    try:
        result = sim_env.run_episode(seed, json.loads(Path('calib_sim.json').read_text()))
    finally:
        policy.detect_letters = original
    n = result['moves']
    # Each attempt has a before/after pair. There is one more decision
    # if the session stops early, then two frames for scoring.
    assert len(timeline) == 2 * n + int(n < 100) + 2
    data = dict(timeline=timeline, result=result)
    (output / 'inputs.json').write_text(json.dumps(data, default=lambda x: x.tolist()))
    print(seed, n, result['pass'], len(timeline), len(set(r['frame'] for r in timeline)), flush=True)


if __name__ == '__main__':
    destination = Path(sys.argv[1]).resolve()
    destination.mkdir(parents=True, exist_ok=True)
    for value in (list(map(int, sys.argv[2:])) or range(100, 120)):
        capture(value, destination)
