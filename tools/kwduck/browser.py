"""Loaded only by the browser verifier, never by the public demonstration."""
import json
import math
from pathlib import Path

import numpy as np
from bridge import bench, TracedGait, run, bodies, walk, dump, starts, profiles

def verify(settings):
    cfg = json.loads(settings)
    data = np.fromfile("/check.f64", dtype="<f8").reshape((-1, 54))
    p = run(0, cfg)
    phys = bodies[0]
    inp = []
    trace = 0
    try:
        while True:
            tag, line, kind, value, key = next(p)
            trace += 1
            if tag == 'B' and line == 130:
                x = value
            if tag == 'W' and line == 51:
                inp.append([*(x[6:20] + bench.BASE), x[3], x[1], x[48], *value, *phys.d.qpos, phys.tick])
    except StopIteration as e:
        outcome = e.value
    marched = np.asarray(inp, dtype=np.float64).reshape((-1, 54))
    num = min(len(data), len(marched))
    delta = np.abs(marched[:num] - data[:num])
    drift = np.where(np.any(delta[:, :17] > 1e-9, axis=1))[0]
    pose = phys.d.qpos.copy()
    integrated = phys.tick
    # Execute the original Python functions without any statement yielding, on a
    # fresh reset. This also checks that tracing does not modify the engine state.
    literal = bench.rollout(phys, *starts[cfg["name"]], profiles[cfg["stage"]],
                            cfg["arm"], cfg["seed"], None)
    if outcome != literal or integrated != phys.tick or not np.array_equal(pose, phys.d.qpos):
        raise ValueError(f'Trace changed the final state in {cfg}')
    # Closed-loop drift is independent from evaluating identical native sensor values.
    tuning = bench.Scalar(cfg["arm"]).tuning
    plain = walk.Gait(tuning)
    instrumented = TracedGait(tuning)
    largest = 0.0
    for row in data:
        args = (row[:14], *row[14:17])
        expected = plain.step(*args)
        g = instrumented.step(*args)
        try:
            while True:
                next(g)
        except StopIteration as e:
            if e.value != expected:
                raise ValueError(f'Trace changed a target in {cfg}')
        largest = max(largest, float(np.abs(row[17:31] - expected).max()))
    if largest > 1e-10 or not math.isfinite(largest):
        raise ValueError(f'Same-observation mismatch {largest} in {cfg}')
    return dump(dict(browser=outcome, browserTicks=integrated, commands=len(inp), statements=trace,
                     common=num, nativeCalls=len(data), maxTargetError=largest,
                     initialPoseDelta=float(delta[0, 31:53].max()) if num else None,
                     firstChangedInput=int(drift[0]) if len(drift) else None,
                     commonClock=bool(np.all(marched[:num, 53] == data[:num, 53])),
                     traceEqualsLiteral=True, final=pose))
