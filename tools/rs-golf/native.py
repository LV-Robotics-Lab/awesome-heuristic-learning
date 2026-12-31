"""Run common.episode unchanged and capture reset state and independent probes.

Only zero-time parameters go in the site package. The private binary files let
the browser test feed identical inputs to the policy and to the arm controller.
Use Python 3.12 and tools/policy-golf/requirements.txt, from a fresh checkout
of the upstream commit. One child runs at a time to bound memory.
"""
import argparse
from hashlib import sha256
from importlib.metadata import version
import json
import logging
import os
from pathlib import Path
import subprocess
import sys
from time import monotonic
from types import ModuleType

HERE = Path(__file__).resolve().parent
PIN = "27be6f38f7f6bae18d95d5cf1020db3eb769c311"
TASKS = ("rs-Lift", "rs-PickPlaceCan", "rs-Stack", "rs-NutAssemblySquare")
for name in ("OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "MKL_NUM_THREADS",
             "OMP_NUM_THREADS", "NUMBA_NUM_THREADS"):
    os.environ[name] = "1"
sys.dont_write_bytecode = True


def checked(root):
    files = {}
    for rel, digest in json.loads((HERE / 'files.json').read_text()).items():
        data = (root / rel).read_bytes()
        if sha256(data).hexdigest() != digest:
            raise ValueError(f"Need unmodified {rel} at {PIN}")
        files[rel] = data
    for pkg, expected in {"numpy": "1.26.4", "mujoco": "3.3.0", "robosuite": "1.5.2"}.items():
        assert version(pkg) == expected, pkg
    return files


def batch(args):
    files = checked(args.repo)
    common = ModuleType('common')
    exec(compile(files["common.py"], "common.py", "exec"), common.__dict__)
    import numpy as np
    logging.disable(logging.CRITICAL)
    import robosuite as suite

    load, make = common.load, suite.make
    task = args.task
    path = str(args.repo / 'tasks' / (task + '.py'))
    def observe_load(*a, **kw):
        policy = load(*a, **kw)

        def measured(obs):
            y = policy(obs)
            trace['action'].append(np.r_[obs, y])
            return y
        return measured

    def observe_make(*a, **kw):
        env = make(*a, **kw)
        reset, pre = env.reset, env._pre_action

        def measured_reset():
            o = reset()
            r = env.robots[0]
            c = r.composite_controller.part_controllers['right']
            m, d = env.sim.model._model, env.sim.data._data
            assert env.lite_physics and env.control_timestep == 0.05
            assert env.model_timestep == m.opt.timestep == 0.002 and m.opt.integrator == 0
            assert m.nu == 9 and m.na == 0 and np.array_equal(d.qpos[:7], c.initial_joint)
            assert not d.time and not np.any(d.qvel) and not np.any(d.ctrl)
            assert np.array_equal(c.origin_ori, np.eye(3))
            assert c.input_ref_frame == 'base' and c.uncoupling and c.lite_physics
            assert np.all(c.kp == 150) and np.all(c.kd == 2 * np.sqrt(150))
            size = m.geom('cube_g0').size if task == 'rs-Lift' else []
            init.update(seed=seed, nq=m.nq, nv=m.nv, ng=m.ngeom, nb=m.nbody,
                        no=9 + o['object-state'].size, base=c.origin_pos.tolist(),
                        reset=np.r_[d.qpos, d.qacc_warmstart, size].tolist(),
                        static={m.body(i).name: np.r_[m.body_pos[i], m.body_quat[i]].tolist()
                                for i in range(m.nbody) if m.body(i).name.startswith(('Visual','bin'))})
            return o

        def measured_pre(action, policy_step=False):
            # Record after setting targets, before integration. Reading MuJoCo
            # views here performs no forward pass and advances no clocks.
            result = pre(action, policy_step)
            if policy_step or detail:
                ctrl = env.robots[0].composite_controller.part_controllers['right']
                d = env.sim.data._data
                row = np.concatenate((d.qpos, d.qvel, ctrl.goal_pos,
                                      ctrl.goal_ori.ravel(), d.ctrl))
                if policy_step:
                    trace['osc'].append(row)
                    trace['clipped'].append(action.copy())
                if detail:
                    trace['inner'].append(row)
            return result
        env.reset, env._pre_action = measured_reset, measured_pre
        return env

    common.load = observe_load
    suite.make = observe_make
    for seed in range(args.start, args.stop):
        target = args.out / task
        target.mkdir(exist_ok=True, parents=True)
        output = target / f'{seed}.json'
        if args.resume and output.exists():
            continue
        detail = seed in {300000, 300097, 300499}
        init, trace = {}, {'osc': [], 'clipped': [], 'action': [], 'inner': []}
        result = common.episode((task, path, seed))
        packed = np.column_stack((trace['action'], trace['clipped'], trace['osc'])).astype('<f8')
        assert packed.shape == (result['steps'], init['no'] + 14 + init['nq'] + init['nv'] + 21)
        assert np.isfinite(packed).all()
        packed.tofile(target / f'{seed}.f64')
        if detail:
            assert len(trace['inner']) == 25 * result['steps']
            np.array(trace['inner'], dtype='<f8').tofile(target / f'{seed}-inner.f64')
        output.write_text(json.dumps(dict(**init, result=result), allow_nan=False) + '\n')
        if seed % 20 == 0 or not result['success']:
            print(task, seed, result['success'], result['steps'], flush=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('repo', type=Path)
    p.add_argument('out', type=Path)
    p.add_argument('--task', choices=TASKS)
    p.add_argument('--first', type=int, default=300000, help='First held-out seed')
    p.add_argument('--count', type=int, default=500, help='Number of consecutive seeds per task')
    p.add_argument('--resume', action='store_true')
    p.add_argument('--start', type=int, help=argparse.SUPPRESS)
    p.add_argument('--stop', type=int, help=argparse.SUPPRESS)
    a = p.parse_args()
    if a.start is not None:
        return batch(a)
    if not 1 <= a.count <= 500 or not 300000 <= a.first <= 300500 - a.count:
        p.error('Use 1–500 consecutive seeds in the range 300000–300499')
    checked(a.repo)
    t0 = monotonic()
    for name in [a.task] if a.task else TASKS:
        for start in range(a.first, a.first + a.count, 50):
            subprocess.run([sys.executable, '-I', '-B', str(Path(__file__).resolve()), str(a.repo),
                            str(a.out), '--task', name, '--start', str(start), '--stop',
                            str(min(start + 50, a.first + a.count)),
                            *(['--resume'] if a.resume else [])], check=True)
            print(f'{name} batch {start}, {monotonic() - t0:.1f}s total', flush=True)


if __name__ == '__main__':
    main()
