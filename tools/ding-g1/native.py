"""Native Track C reference runs. Keep all per-frame files in private scratch storage."""
from pack import setup,SYNTH,C2,SHA,HASH_C2,TRACK,DST,POLICY
import argparse, json, sys
from pathlib import Path
import numpy as np
import mujoco as mj
import scipy
import platform

def trial(repo,clip,case,dest):
    from benchmark.sim_env import G2DanceEnv, G2PerturbConfig
    from benchmark.contract import load_verified_policy
    from benchmark.evaluator import STAGE_B_GRID, _tracking
    path=repo/'assets/clips'/(SYNTH if clip=='demo' else C2)
    assert SHA(path.read_bytes())==(SHA((DST/SYNTH).read_bytes()) if clip=='demo' else HASH_C2)
    plant=G2DanceEnv(clip_path=path,perturb=dict(STAGE_B_GRID,nominal=G2PerturbConfig())[case])
    result=load_verified_policy(repo/TRACK/POLICY)
    policy=result[0] if isinstance(result,tuple) else result
    policy.reset(str(plant.nominal_xml_path),plant.clip.snapshot(),rig=plant.rig)
    rows=[]
    data=[]
    base=dest/f'{clip}-{case}'
    policy.ref.astype('<f8').tofile(str(base)+'.ref')
    while not plant.done:
        obs=plant.observe()
        cmd=policy.step(obs)
        pose=plant.step(cmd)
        rows.append(pose)
        data.append(np.concatenate([cmd.q_des,cmd.dq_des,cmd.kp,cmd.kd,cmd.tau_ff,
            plant.data.qpos,pose['joint_torques'],[pose[k] for k in ('mpjpe_mm','q_mae_rad','tilt_err_deg')]]))
        if pose['fail_reason']:
            break
    out={'clip':clip,'case':case,'frames':plant.num_frames,'ticks':len(rows),'reason':pose['fail_reason'],
         'tracking':_tracking(rows),'python':platform.python_version(),'mujoco':mj.__version__,
         'numpy':np.__version__,'scipy':scipy.__version__}
    a=np.array(data,dtype='<f8')
    assert a.shape==(len(rows),213)
    a.tofile(str(base)+'.bin')
    Path(str(base)+'.json').write_text(json.dumps(out,indent=2))
    print(clip,case,len(rows),pose['fail_reason'],round(out['tracking']['mpjpe_mm'],6),flush=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('repo',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--c2',action='store_true')
    ap.add_argument('--cases',nargs='+',default=['nominal','lat_10ms','mu_0.6','push_and_noise'])
    args=ap.parse_args()
    repo=args.repo.resolve()
    setup(repo)
    for k in (POLICY,'benchmark/contract.py','benchmark/sim_env.py','benchmark/evaluator.py'):
        assert (repo/TRACK/k).read_bytes()==(DST/Path(k).name).read_bytes(),k
    dest=args.out.resolve()
    if dest.is_relative_to(DST.parents[2]):raise ValueError('Use a private output directory outside the repository')
    dest.mkdir(parents=True,exist_ok=True)
    for clip in (['demo','c2'] if args.c2 else ['demo']):
        for case in args.cases:
            if clip=='demo' and case=='push_and_noise':
                case='imu_enc_noise'
            trial(repo,clip,case,dest)
