"""Run the upstream experiment with its native offscreen camera. Use a scratch output directory."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import numpy as np
import cv2
import mujoco as mj

# Nothing invokes the optional video recorder on this path.
sys.modules['media'] = SimpleNamespace(Video=None)
sys.path.insert(0, str(Path.cwd()))
import sim_env
import policy


def run(seed, folder):
    captures = []
    orig = policy.detect_letters
    def camera(bgr, calib):
        detected = orig(bgr, calib)
        if not captures and seed == 100:
            cv2.imwrite(str(folder/'top.png'), bgr)
        captures.append(dict(sha=sha256(bgr.tobytes()).hexdigest(), detected=detected))
        return detected

    states = []
    native_step = mj.mj_step
    def step(m,d,nstep):
        native_step(m,d,nstep=nstep)
        states.append(np.r_[nstep, d.ctrl, m.actuator_forcerange[5], d.qpos, d.xpos.flatten(), d.xmat.flatten(), d.actuator_force])

    policy.detect_letters = camera
    mj.mj_step = step
    try:
        row = sim_env.run_episode(seed)
    finally:
        policy.detect_letters = orig
        mj.mj_step = native_step
    print(seed, row['kind'], row['pass'], row['moves'], row['sim_s'],len(captures),flush=True)
    (folder/f'{seed}.json').write_text(json.dumps(dict(result=row, captures=captures), default=lambda x:x.tolist()))
    np.asarray(states,dtype='<f8').tofile(folder/f'{seed}.f64')


if __name__=='__main__':
    out = Path(sys.argv[1]).resolve()
    out.mkdir(parents=True,exist_ok=True)
    print('Native', sys.version,mj.__version__,np.__version__,cv2.__version__,flush=True)
    for seed in range(100,120):
        run(seed, out)
