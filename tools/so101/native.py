"""Run the pinned simulation functions. The policy receives the original images and joint readings."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import sys
import time
import zlib

from prepare import REV, HERE, sha


def truth(w):
    if hasattr(w, 'seated_in'):
        return dict(box=w.box, bar=w.bar_state(), lift=w.box_lift(), seat=w.seated_in())
    return dict(parts={n: w.where(n) for n in ('peg', 'flat', 'tall')}, on=w.stacked())


def packet(obj):
    return json.dumps(obj, default=lambda x: x.tolist(), ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('upstream', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--case', action='append', default=[], help='swap:SEED[:GAP] or stack:SEED[:DRIFT]')
    parser.add_argument('--redo', action='store_true')
    a = parser.parse_args()
    for n, h in json.loads((HERE/'upstream.json').read_text()).items():
        if sha((a.upstream/n).read_bytes()) != h:
            raise ValueError('Upstream source changed: ' + n)
    for n in ('rustypot', 'google', 'dotenv', 'serial', 'gso101.real', 'gso101.service', 'gso101.brain', 'gso101.record'):
        sys.modules[n] = None
    sys.path.insert(0, str(a.upstream.resolve()))
    from sim import world, swap, stack
    import cv2
    import numpy as np
    import scipy
    import mujoco
    cv2.setNumThreads(1)
    versions = dict(python=sys.version.split()[0], numpy=np.__version__, opencv=cv2.__version__,
                    scipy=scipy.__version__, mujoco=mujoco.__version__, revision=REV)
    if versions['mujoco'] != '3.17.0':
        raise ValueError(versions)
    a.output.mkdir(exist_ok=True, parents=True)
    # Direct post-call observers. No changes to controls, observations, random draws or scoring.
    old_frame, old_tick = world.SimWorld.frame, world.SimWorld.tick

    def frame(w, name='top'):
        pixels, stamp = old_frame(w, name)
        if not frames:
            (a.output / (key + '.bgr')).write_bytes(zlib.compress(pixels.tobytes(), 1))
        frames.append([name, stamp, len(trace), hashlib.sha256(pixels).hexdigest(), truth(w)])
        return pixels, stamp

    def tick(w):
        old_tick(w)
        trace.append(np.r_[w.now(), w.data.ctrl, w.data.qpos].tolist())

    world.SimWorld.frame, world.SimWorld.tick = frame, tick
    cases = ([f'swap:{i}' for i in range(20)] + [f'stack:{i}' for i in range(24)] +
             [f'swap:{i}:0.15' for i in range(20)] + [f'stack:{i}:5' for i in range(4)])
    for case in a.case or cases:
        mode, arg, *v = case.split(':')
        seed = int(arg)
        if mode not in ('swap', 'stack') or len(v) > 1:
            raise ValueError(case)
        param = float(v[0]) if v else (None if mode == 'swap' else 2.0)
        key = mode + '-' + str(seed) + (('-' + str(v[0])) if v else '')
        out = a.output / (key+'.json')
        if out.exists() and not a.redo:
            continue
        frames, trace = [], []
        start = time.time()
        if mode == 'swap':
            results = swap.trials(seed, gap=param)
        else:
            results = [stack.trial(seed, drift=param)]
        record = dict(mode=mode, seed=seed, param=param, versions=versions, results=results,
                      frames=frames, count=len(trace), stride=len(trace[0]))
        (a.output/(key+'.f64')).write_bytes(np.array(trace, dtype='<f8').tobytes())
        out.write_text(packet(record)+'\n')
        print(key, [bool(r['ok']) for r in results], len(trace), len(frames), round(time.time()-start, 2), flush=True)


if __name__ == '__main__':
    main()
