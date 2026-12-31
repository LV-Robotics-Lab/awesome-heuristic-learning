"""Feed the genuine Chrome observations to each original native policy.

Inputs are captured immediately after d.ctrl is assigned and before mj_step.
The recorded observations are used for this check only, outside the demo.
"""
import argparse
import gzip
import importlib
import json
from pathlib import Path
import sys

import mujoco as mj
import numpy as np

from inputs import verify, TASKS


def replay(up, folder):
    assert mj.__version__ == "4.2.0" and np.__version__ == "2.6.0"
    published = verify(up)
    sys.path.insert(0, str(up.resolve()))
    modules = {k: importlib.import_module(k + ".sim.env") for k in published}
    rows = []
    for file in sorted(folder.glob("v*-*.bin.gz")):
        key = file.name.split(".bin.gz")[0]
        version, plan, task, number = key.split("-")
        seed = published[plan][task][int(number) - 1]["seed"]
        details = json.loads((folder / (key + ".json")).read_bytes())
        m, d, agent = modules[version].start(TASKS[task], seed)
        n = len(agent.g)
        a, b = m.nq, m.nq + m.nv
        c, width = b + 3 * n, b + 12 * n + m.nu
        assert m.nu == 14
        packets = np.frombuffer(gzip.decompress(file.read_bytes()), "<f8").reshape(-1, width)
        assert len(packets) == details["counts"][details["labels"].index("d.ctrl[:] = out")]
        initial = np.concatenate((d.qpos,d.qvel,d.xpos[19:19+n].ravel(),d.xmat[19:19+n].ravel()))
        start_error = float(np.abs(initial-packets[0,:-14]).max())
        transitions = []
        maximum = 0.0
        peak = -1
        expected = 0
        for step, obs in enumerate(packets):
            ctrl = agent.step(obs[:a], obs[a:b], obs[b:c].reshape(-1, 3), obs[c:-14].reshape(-1, 9))
            if not transitions or transitions[-1][1:] != [agent.phase,agent.i]:
                transitions.append([step,agent.phase,int(agent.i)])
            error = float(np.abs(ctrl - obs[-14:]).max())
            assert np.isfinite(error)
            if error > maximum:
                maximum, peak = error, step
            if error == 0:
                expected += 1
        assert transitions == details["transitions"], key
        paths = details["entries"]
        assert any(path.endswith(" › mj_jac") for path in paths)
        assert any(path.endswith(" › numpy.linalg.solve") for path in paths)
        if version == "v2" and task in ("jepa", "disturb"):
            assert any(path.endswith(" › mj_geomDistance") for path in paths)
        item = dict(case=key, seed=seed, commands=len(packets), exact_commands=expected,
                    max_abs=maximum, peak_step=peak, max_start_error=start_error,
                    matched_phase_item_changes=len(transitions), highlighted_ops=details["activeSpan"],
                    operations=sum(details["counts"]), checkpoint_after=details["during"]-1,
                    different_call_paths=len(set(paths)))
        print(key, len(packets), maximum, flush=True)
        rows.append(item)
    assert len(rows)==14
    return rows


if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source", type=Path)
    p.add_argument("browser", type=Path)
    p.add_argument("output", type=Path)
    args=p.parse_args()
    results = replay(args.source,args.browser)
    with args.output.open("x") as f:
        json.dump(results, f, indent=2)
        f.write("\n")
