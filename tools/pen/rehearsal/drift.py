"""Read a scored trajectory after mj_step, outside the policy and test world."""
import json
from pathlib import Path
import sys

import numpy as np

from native import setup, SEEDS


def capture(project, seed, kind, binary):
    assert kind in ("base", "ours") and seed in SEEDS
    runner, _ = setup(project)
    runner["setup"](project / ("rehearse.py" if kind == "ours" else "upstream/365b.py"), False)
    engine = runner["one"].__globals__
    m, d = engine["M"], engine["D"]
    a = np.empty((12000, 129), dtype="<f8")
    mon = sys.monitoring
    tool = mon.PROFILER_ID
    captured = 0
    position = runner["ev"]["evaluate"].__code__

    def line(code, number):
        nonlocal captured
        if number != 91:
            return mon.DISABLE
        # At this line mj_step has returned. Record only evaluator physics,
        # never supplying these states or target angles to the controller.
        row = a[captured]
        row[:22] = d.ctrl[::2]
        row[22:44] = m.dof_frictionloss[:22]
        row[44:73] = d.qpos
        row[73:101] = d.qvel
        row[101:] = d.qacc
        captured += 1

    mon.use_tool_id(tool, "first-drift")
    try:
        mon.register_callback(tool, mon.events.LINE, line)
        mon.set_local_events(tool, position, mon.events.LINE)
        _, passed, turns, _ = runner["one"](seed)
    finally:
        mon.set_local_events(tool, position, 0)
        mon.register_callback(tool, mon.events.LINE, None)
        mon.free_tool_id(tool)
    assert captured == len(a)
    a.tofile(binary)
    print(json.dumps({"passed": passed, "turns": turns}))


if __name__ == "__main__":
    capture(Path(sys.argv[1]).resolve(), int(sys.argv[2]), sys.argv[3], sys.argv[4])
