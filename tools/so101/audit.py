"""Reference observer loaded only by the local validation script."""
import atexit
import gc
import hashlib
import cv2
import json
import sys
import numpy as np
import scipy
import mujoco
from sim import world, swap, stack
import so101_mj

def truth(w):
    if hasattr(w, 'seated_in'):
        return dict(box=w.box, bar=w.bar_state(), lift=w.box_lift(), seat=w.seated_in())
    return dict(parts={n: w.where(n) for n in ('peg', 'flat', 'tall')}, on=w.stacked())


def run_case(mode, seed, value):
    first, frames, trace = [], [], []
    old_frame, old_tick, old_close = world.SimWorld.frame, world.SimWorld.tick, world.SimWorld.close

    def frame(w, name='top'):
        pixels, stamp = old_frame(w, name)
        if not frames:
            first.append(pixels.copy())
        frames.append([name, stamp, len(trace), hashlib.sha256(pixels).hexdigest(), truth(w)])
        return pixels, stamp

    def tick(w):
        old_tick(w)
        trace.append(np.r_[w.now(), w.data.ctrl, w.data.qpos].tolist())

    def close(w):
        old_close(w)
        atexit.unregister(w.close)

    world.SimWorld.frame, world.SimWorld.tick, world.SimWorld.close = frame, tick, close
    try:
        if mode == 'swap':
            results = swap.trials(seed, gap=value if value > 0 else None)
        else:
            results = [stack.trial(seed, drift=value)]
        versions = dict(python=sys.version.split()[0], numpy=np.__version__, opencv=cv2.__version__,
                        scipy=scipy.__version__, mujoco=mujoco.__version__)
        record = dict(mode=mode, seed=seed, param=value if mode != 'swap' or value > 0 else None, versions=versions,
                      results=results, frames=frames, count=len(trace), stride=len(trace[0]))
        so101_mj.validation(first[0], np.array(trace, dtype='<f8'))
        return json.dumps(record, default=lambda x: x.tolist(), ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    finally:
        world.SimWorld.frame, world.SimWorld.tick, world.SimWorld.close = old_frame, old_tick, old_close
        gc.collect()
