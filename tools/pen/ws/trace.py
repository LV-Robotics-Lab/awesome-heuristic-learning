"""Capture each solver return in the author's driver. Only for trace.mjs."""
import importlib
import json
from pathlib import Path
import sys

import numpy as np

from native import SEEDS, publication


def capture(root, seed, variant, output, shared=None):
    assert seed in SEEDS and variant in ("ws", "base")
    publication(root)
    sys.path.insert(0, str(root))
    driver = importlib.import_module("evaluate")
    assert driver.P == root
    evaluator = str(root / "upstream/eval.py")
    shim = None
    if shared:
        from friction import CommonDecay
        shim = CommonDecay(shared)
    monitor = sys.monitoring
    tool = monitor.PROFILER_ID
    track = np.empty((12000, 129), dtype="<f8")
    steps = 0
    m = d = active = None
    floor = touch = None

    def enter(code, offset):
        nonlocal m, d, active
        if code.co_name == "evaluate" and code.co_filename == evaluator:
            frame = sys._getframe(1)
            f = frame.f_locals
            m, d, active = f["m"], f["d"], code
            if shim is not None:
                assert frame.f_globals["np"] is np and frame.f_globals is not driver.__dict__
                # The driver creates a private evaluator module for each run.
                frame.f_globals["np"] = shim
            monitor.set_local_events(tool, code, monitor.events.LINE | monitor.events.PY_RETURN)

    def line(code, number):
        nonlocal steps, touch
        if number == 91:
            # eval.py:90 has run mj_step. Inspect the actual arrays in place.
            row = track[steps]
            row[:22] = d.ctrl[::2]
            row[22:44] = m.dof_frictionloss[:22]
            row[44:73] = d.qpos
            row[73:101] = d.qvel
            row[101:] = d.qacc
            steps += 1
        elif number == 97 and touch is None:
            if sys._getframe(1).f_locals["touched"]:
                touch = steps
        else:
            return monitor.DISABLE

    def exit(code, offset, result):
        nonlocal floor
        if code is active:
            f = sys._getframe(1).f_locals
            assert np.array_equal(track[:, 66:73], f["trajectory"][1:])
            assert bool(touch) == bool(f["touched"])
            floor = int(f["hits"][0]) if len(f["hits"]) else None

    monitor.use_tool_id(tool, "solver transcript")
    try:
        monitor.register_callback(tool, monitor.events.PY_START, enter)
        monitor.register_callback(tool, monitor.events.LINE, line)
        monitor.register_callback(tool, monitor.events.PY_RETURN, exit)
        monitor.set_events(tool, monitor.events.PY_START)
        row = driver.trial((seed, variant == "base", False))
    finally:
        if active is not None:
            monitor.set_local_events(tool, active, 0)
        monitor.set_events(tool, 0)
        for e in (monitor.events.PY_START, monitor.events.LINE, monitor.events.PY_RETURN):
            monitor.register_callback(tool, e, None)
        monitor.free_tool_id(tool)
    assert steps == len(track) and np.isfinite(track).all()
    if shim is not None:
        assert shim.calls == steps
        row["sharedDecayCalls"] = shim.calls
    track.tofile(output)
    print(json.dumps(dict(steps=steps, firstTouch=touch, floor=floor, **row)))


if __name__ == "__main__":
    capture(Path(sys.argv[1]).resolve(), int(sys.argv[2]), *sys.argv[3:])
