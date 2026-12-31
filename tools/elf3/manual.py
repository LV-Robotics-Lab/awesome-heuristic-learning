"""Native reference for an interactive input diagnostic. Streams data to manual.mjs."""
import ast
import json
import sys
from pathlib import Path

import mujoco as mj
import numpy as np
from native import verify


def main(root):
    verify(root)
    assert mj.__version__ == '3.11.0' and np.__version__ == '1.26.4'
    sys.path.insert(0, str(root))
    from policy import heuristic_walk as walk
    from sim.env import Environment
    from sim.perturbations import Conditions

    # Avoid importing the window manager, GPU driver and window callback loop.
    path = root / 'viewer/play_keyboard.py'
    block, = [c for c in ast.parse(path.read_bytes()).body
              if isinstance(c, ast.ClassDef) and c.name == 'Controls']
    scope = dict(clip=walk.clip, COMMAND_LIMITS=walk.COMMAND_LIMITS)
    exec(compile(ast.Module(body=[block], type_ignores=[]), str(path), 'exec'), scope)
    controls = scope['Controls']()
    env = Environment(Conditions(imu_hz=500), hz=500)
    plan = json.load(sys.stdin)
    data = env.data
    advance = mj.mj_step2

    def record(model, d):
        advance(model, d)
        fields = np.r_[d.qpos, d.qvel, d.ctrl, controls.cmd, controls.angle, controls.magnitude,
                       model.geom('sim_floor').friction[0], d.xfrc_applied[env.pelvis, :2]]
        assert fields.size == 114
        sys.stdout.buffer.write(fields.astype('<f8').tobytes())

    mj.mj_step2 = record
    try:
        for tick in range(plan['ticks']):
            for ch in plan['keys'].get(str(tick), ''):
                controls.key(ord(ch), env)
            env.step(controls.cmd)
            if data.qpos[2] < .78 or data.xmat[1, 8] < np.cos(np.deg2rad(30)):
                break
    finally:
        mj.mj_step2 = advance


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
