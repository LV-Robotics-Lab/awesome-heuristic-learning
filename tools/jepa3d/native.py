"""Run the author's policy, RGB cameras, MuJoCo and grader on published starts."""
import argparse
import hashlib
import json
import platform
import time
from pathlib import Path
import cv2
import mujoco
import numpy as np
from mj_demo import policy_color_3kb as policy
from mj_demo.env_color_jepa import COLOR_FONT_PATH, ColorJepaEnv
from mj_demo.env_mujoco import MjScenario
from mj_demo.eval_mj import VisionOnlyObs, check_ast_anti_cheat

ROOT = Path(policy.__file__).resolve().parents[1]
LOG = json.loads((ROOT/'results/mj_color_3kb_results.json').read_bytes())
BY_SEED = {row['seed']:row for row in LOG['episodes']}
assert sorted(BY_SEED)==list(range(70000,70200))
assert hashlib.sha256(Path(policy.__file__).read_bytes()).hexdigest()==LOG['policy_sha256']
assert not check_ast_anti_cheat(Path(policy.__file__))
cv2.setNumThreads(1)

def scenario(seed):
    row = BY_SEED[seed]
    return MjScenario(row['stage'], seed, row['word'], 0, 0, row['perturb'],
                      row['perturb_count'], ('arialbd',), row['max_steps'])

def observe(o):
    return VisionOnlyObs(o.overhead, o.wrist_l, o.wrist_r, o.target_word)

def version():
    return dict(mujoco=mujoco.__version__, opencv=cv2.__version__, numpy=np.__version__,
                python=platform.python_version(),host=platform.system()+' '+platform.machine(),
                font=Path(COLOR_FONT_PATH or 'default').name,sha256=LOG['policy_sha256'])

def run(env,seed,capture=None):
    sc = scenario(seed)
    obs = env.reset(sc)
    m = policy.load_policy()
    m.reset(sc.target_word)
    events = []
    done = False
    t0 = time.monotonic()
    while not done:
        view = observe(obs)
        cmd = m.act(view)
        if capture: capture(env,view,cmd,m,obs.step)
        obs,done,info = env.step(cmd)
        if info['perturb_active']:
            if events and events[-1][1]==obs.step-1:events[-1][1] += 1
            else:events.append([obs.step,obs.step,info['perturb_label']])
    return dict(seed=seed,steps=obs.step,success=bool(info['success']),
                slots=''.join(str(int(b)) for b in info['slots_ok']),events=events,
                seconds=round(time.monotonic()-t0,3))

def main():
    a = argparse.ArgumentParser()
    a.add_argument('seeds',type=int,nargs='*')
    a.add_argument('--capture',type=Path)
    a.add_argument('--all',action='store_true')
    args = a.parse_args()
    print(json.dumps(version()),flush=True)
    env = ColorJepaEnv()
    try:
        for seed in (sorted(BY_SEED) if args.all else args.seeds or [70000,70100,70101,70094]):
            def capture(env,v,cmd,m,t):
                if t not in (0,2,14,15,16,17,18,19,20,21,22,23,24,30,51,76,98,125,135,169,290,360):return
                dest=args.capture/f'{seed}-{t}'
                dest.parent.mkdir(exist_ok=True,parents=True)
                d=env.data
                dest.with_suffix('.rgb').write_bytes(v.overhead.tobytes()+v.wrist_l.tobytes()+v.wrist_r.tobytes())
                dest.with_suffix('.json').write_text(json.dumps(dict(
                    gp=d.geom_xpos.ravel().tolist(),gr=d.geom_xmat.ravel().tolist(),
                    cp=d.cam_xpos.ravel().tolist(),cr=d.cam_xmat.ravel().tolist(),
                    qpos=d.qpos.tolist(),ctrl=cmd.tolist(),T={k:[p.real,p.imag,h] for k,(p,h) in m.T.items()})))
            print(json.dumps(run(env,seed,capture if args.capture else None)),flush=True)
    finally:
        env.close()

if __name__=='__main__':main()
