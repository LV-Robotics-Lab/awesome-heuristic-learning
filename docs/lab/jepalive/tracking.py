"""Event-triggered regrasping for the four-disturbance experiment."""

import time
from collections import deque

import numpy as np
import policy  # Pinned RGB projection and motion planner under sim/.


class SettledLetter:
    """Track J at 10 Hz. Wait for > 25 mm displacement and 400 ms of stillness."""

    def __init__(self, reference=None):
        self.reference = reference
        self.recent = deque(maxlen=5)

    def update(self, image):
        pixels = policy.loc(policy.pts(image)[0])
        if len(pixels) < 80:
            self.recent.clear()
            return False
        center = pixels.mean()
        if self.reference is None:
            self.reference = center
        if abs(center - self.reference) < 0.025:
            self.recent.clear()
            return False
        self.recent.append(center)
        return len(self.recent) == self.recent.maxlen and all(
            abs(center - old) < 0.0005 for old in self.recent
        )


def run(look, step, home):
    # The upstream planner interleaves home holds and four reach/grasp/return
    # sequences. Replace only those holds with vision-driven waiting.
    first = True

    def observe():
        nonlocal first
        # The next push can begin during retraction. Compare against the
        # calibrated blue centroid at the goal instead of the first frame back.
        detector = SettledLetter(None if first else -0.122 + 0.173j)
        if not first:
            for _ in range(10):
                step(home)
        first = False
        while True:
            image = look()
            if detector.update(image):
                return image
            for _ in range(5):
                step(home)

    def move(target):
        if not np.allclose(target, home, rtol=0, atol=1e-10):
            step(target)

    policy.run("tracking", observe, move)


def evaluate_reactive(e, seed, save=None):
    """Score only in the environment. The controller gets pixels and motor targets."""
    home = e.reset(seed)
    start = time.monotonic()
    ticks = 0
    lifted = False
    times, triggers, cycles = [], [], []
    waiting = True

    def look():
        nonlocal waiting
        waiting = True
        times.append(round(e.d.time, 2))
        return e.rgb(["head"])["head"]

    def step(action, *, holding=False):
        nonlocal ticks, lifted, waiting
        if ticks >= 1600 and not holding:
            raise TimeoutError("tracking horizon")
        if waiting and not np.array_equal(action, home):
            triggers.append(round(e.d.time, 2))
            waiting = False
        e.step(action, 20)
        ticks += 1
        if save is not None:
            save(e.d, ticks)
        lifted |= bool(e.d.body("J").xpos[2] > 0.022)
        # Match the benchmark checkpoints. No checkpoint is passed to run().
        if ticks in (324, 774, 1189, 1600):
            u = e.metrics()
            cycles.append(
                [lifted, u["aligned"], u["error_mm"]["J"], u["angle_deg"]["J"]]
            )
            lifted = False

    error = ""
    try:
        run(look, step, home)
    except TimeoutError as exc:
        error = str(exc)
    while ticks < 1600:
        step(home)
    ok = (
        not error
        and len(cycles) == 4
        and all(lift and n == 4 for lift, n, _, _ in cycles)
    )
    for _ in range(5):
        for _ in range(5):
            step(home, holding=True)
        ok &= e.metrics()["aligned"] == 4
    return {
        "task": e.task,
        "variant": "reactive",
        "seed": seed,
        "pass_trial": bool(
            ok and not e.d.warning.number.any() and np.isfinite(e.d.qpos).all()
        ),
        "cycles": cycles,
        "end": e.metrics(),
        "rgb_times": times,
        "trigger_s": triggers,
        "duration_s": round(e.d.time, 2),
        "wall_s": round(time.monotonic() - start, 3),
        "error": error,
    }, []
