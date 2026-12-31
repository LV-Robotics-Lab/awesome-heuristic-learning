"""One attempt with the A077 lift and contact criterion, measured from release."""

from collections.abc import Callable
from dataclasses import dataclass

import mujoco as mj
import numpy as np

from simulation.criterion import SAMPLES, consecutive
from simulation.rigs import build

from .candidate4 import create
from .scene import HZ, LAST, Layout, Scene


@dataclass(frozen=True)
class Outcome:
    success: bool
    longest_hold: int
    wait_frames: int
    timeout: bool


def _touching(scene: Scene) -> bool:
    m, d = scene.m, scene.d
    force = np.empty(6)
    for i, c in enumerate(d.contact):
        a, b = m.geom_bodyid[c.geom]
        other = b if a == scene.target else a if b == scene.target else -1
        if scene.first <= other < scene.target:
            mj.mj_contactForce(m, d, i, force)
            if force[0] > 1e-5:
                return True
    return False


def run(
    hand: str, kind: str, obj: dict, layout: Layout, observe: Callable | None = None
) -> Outcome:
    """Pass an optional host observer for replay. The controller receives only clouds and q."""
    spec = build(f"{hand}.xArm7.Table.Vertical")
    scene = Scene(spec, obj, kind, layout)
    policy = create(hand, spec)
    d = scene.d
    z0 = float(d.xpos[scene.target, 2])
    waited = 0
    while not policy.ready(scene.object_xyz(), scene.env):
        if waited >= 10 * HZ:
            if observe:
                observe(scene)
            if d.warning.number.any():
                raise RuntimeError("Solver warning while waiting")
            return Outcome(False, 0, waited, True)
        for _ in range(4):
            if observe:
                observe(scene)
            scene.step()
        waited += 4
    best = count = 0
    for t in range(LAST + 1):
        if observe:
            observe(scene)
        action = policy.step(t, scene.object_xyz(), scene.env, d.qpos[scene.addr])
        count = consecutive(count, d.xpos[scene.target, 2] - z0, _touching(scene))
        best = max(best, count)
        if t < LAST:
            if not np.all(np.isfinite(action)):
                raise ValueError("Nonfinite joint target")
            scene.step(action)
    if d.warning.number.any() or abs(d.time - (LAST + waited) / HZ) > 1e-5:
        raise RuntimeError("Solver warning or incorrect rollout duration")
    return Outcome(best >= SAMPLES, best, waited, False)
