"""Package the original programs, unstepped physical models and reset draws."""
from pathlib import Path
from importlib import metadata
import argparse
import csv
import gzip
import hashlib
import json
import shutil

import numpy as np
import mujoco as mj
import gymnasium as gym
from dm_control import suite

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "docs/lab/korimove"
COMMIT = '1eee18e784b768a96a762386da5f245502f4fa72'
PINNED = {
    'LICENSE': '05d2a1c0a0a281fa9548b0b6a2738b5f1c6d5827d02ce155d2049ffaef1cb36b',
    'methods/quadruped/restart.py': '1a9bd65851f9f951f62c85b88bc90bcd7671c57c9c905d62f81fa59bac8ff581',
    'methods/quadruped/gait.json': 'eaf8787d35b30d04e1642fadeb238869386ecd7a9a713377272cd54e70d68c5c',
    'methods/quadruped/seeds.json': '015cc937d0cf66b3066e376ff4de79b26b9a1617be472a875d2ff0246b42457a',
    'extensions/swimmer/policy.py': '9a5c7e69336a705cc20f431db3e53aa30160e10bbeea523b5e3e6c34ca12be04',
    'extensions/swimmer/holdout.csv': '5bc2fbdf78131161d72290cbb9866b6b36e23dfcd97eb20ccc5b54cd0e1beb02',
    'extensions/swimmer/replication.csv': '107129fc593379b16f9fd085b3dac95f33478830384c42533c6e64cc2accefde',
    'supplement/quadruped.csv': 'fe554d6a9a1d7fd31c9814c43e105c9fd41d2d5fae91382727936cfcb0d39e41',
}
VERSIONS = {'gymnasium':'1.4.0','dm-control':'1.0.54','mujoco':'4.2.0','numpy':'2.6.0'}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def checked(root):
    for name, version in VERSIONS.items():
        if metadata.version(name) != version:
            raise ValueError(f"{name} {version} required")
    for path, digest in PINNED.items():
        if sha((root / path).read_bytes()) != digest:
            raise ValueError(f"Unexpected source for {path}")


def panels(root):
    result = {}
    for name in ('holdout', 'replication'):
        with (root / 'extensions/swimmer' / f'{name}.csv').open(newline='') as f:
            result[name] = [int(r['seed']) for r in csv.DictReader(f) if r['policy']=='steer']
    result['quad'] = json.loads((root / 'methods/quadruped/seeds.json').read_text())
    assert all(len(set(v)) == len(v) == 40 for v in result.values())
    assert not set(result['holdout']) & set(result['replication'])
    return result


def save_model(m, name):
    # The renderer uses its own colors. The asset textures carry no physics.
    m.tex_data.fill(0)
    dst = bytearray(mj.mj_sizeModel(m))
    mj.mj_saveModel(m, None, np.frombuffer(dst, dtype='u1'))
    with (WEB / f'{name}.bin').open('wb') as out:
        with gzip.GzipFile(filename='', fileobj=out, mode='wb', mtime=0) as gz:
            gz.write(dst)
    return dict(nq=m.nq, nv=m.nv, nu=m.nu, ngeom=m.ngeom, step=m.opt.timestep,
                bytes=len(dst), digest=sha(dst))


def package(root):
    checked(root)
    seeds = panels(root)
    files = {}
    for path, dest in [('extensions/swimmer/policy.py','policy.py.txt'),
                       ('methods/quadruped/restart.py','restart.py.txt'),
                       ('methods/quadruped/gait.json','gait.json'),
                       ('LICENSE','LICENSE-Policy.txt')]:
        shutil.copyfile(root / path, WEB / dest)
        files[dest] = PINNED[path]
    files['bridge.py'] = sha((WEB / 'bridge.py').read_bytes())
    for package, label in [('gymnasium', 'Farama'), ('dm-control', 'ControlSuite')]:
        dist=metadata.distribution(package)
        for f in dist.files:
            if '/licenses/' in str(f) and f.name in ('AUTHORS','LICENSE'):
                shutil.copyfile(f.locate(), WEB / f'{f.name}-{label}.txt')

    env = gym.make('Swimmer-v5')
    base = env.unwrapped
    assert base.frame_skip==4 and base.dt==.04 and env.spec.max_episode_steps==1000
    assert base._ctrl_cost_weight==.0001 and base._forward_reward_weight==1
    assert not base.init_qpos.any() and not base.init_qvel.any()
    swim = save_model(base.model, 'swim')
    noise = {}
    for seed in seeds['holdout']+seeds['replication']:
        obs, _ = env.reset(seed=seed)
        draws = np.random.default_rng(seed).uniform(-.1, .1, 10)
        assert np.array_equal(base.data.qpos, draws[:5])
        assert np.array_equal(base.data.qvel, draws[5:])
        assert np.array_equal(obs, draws[2:])
        # Keep U[0,1) samples. The browser applies the symmetric interval.
        raw = np.random.default_rng(seed).random(10)
        assert np.allclose((raw-.5)*.2, draws, atol=2e-17, rtol=0)
        noise[seed] = raw.tolist()
    env.close()

    # Preserve the generated run model and the four standard normal draws.
    # The height search is executed again in the browser using MuJoCo contacts.
    scene = suite.load('quadruped','run',task_kwargs={'random':seeds['quad'][0]})
    scene.reset()
    assert scene._n_sub_steps == 4 and scene.physics.legacy_step and scene._step_limit==1000
    m = scene.physics.model.ptr
    assert m.opt.integrator == mj.mjtIntegrator.mjINT_EULER
    assert m.body('torso').id==1
    assert [m.sensor(k).adr[0] for k in ('imu_accel','imu_gyro','velocimeter')]==[0,3,6]
    quad = save_model(m, 'quad')
    normals = {}
    for seed in seeds['quad']:
        v = np.random.RandomState(seed).randn(4)
        a,b,c,d = v*v
        assert np.isclose(np.sqrt((a+c)+(b+d)), np.linalg.norm(v), atol=1e-15, rtol=0)
        normals[seed] = v.tolist()
    scene.close()
    (WEB/'panels.js').write_text('// Source panel seeds. Generated by tools/korimove/pack.py.\n'
                                  +'export const panels='+json.dumps(seeds,separators=(',',':'))+';\n')
    payload = dict(commit=COMMIT, files=files, models=dict(swim=swim,quad=quad),
                   uniforms=noise, normals=normals)
    (WEB/'assets.js').write_text('// Models and random reset draws only. Generated by tools/korimove/pack.py.\n'
                                 +"import {panels} from './panels.js';\n"
                                 +"export const assets={panels,..."+json.dumps(payload,separators=(',',':'))+"};\n")


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    package(parser.parse_args().source.resolve())
