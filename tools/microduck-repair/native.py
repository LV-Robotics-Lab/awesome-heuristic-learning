"""Evaluate only pinned MIT controllers. Run the original judge and simulator with an in-process policy transport."""
from pathlib import Path
from contextlib import contextmanager
from dataclasses import asdict
from hashlib import sha256
from argparse import ArgumentParser
import sys, json, os, time

import numpy as np
import mujoco
from duck_lab.v2 import spec, verifier, worker

HERE = Path(__file__).resolve().parent
PINS = json.loads((HERE/'pins.json').read_text())
ALL = ['env_02','env_03','env_01','env_04','env_05','env_06']
JOBS = ('walk','sit_stand','ground_pick')


def pinned(folder, key):
    p = PINS[key]
    name, skill, side = key.split('/')
    body = (folder/p['source']).read_bytes()
    if sha256(body).hexdigest() != p['sha']:
        raise ValueError('Unknown controller '+key)
    code = body.decode()
    verifier.validate_controller(code)
    group = 'frozen_phase1' if side=='frozen' else 'opus'
    record = (folder/'release'/'runs_v2'/name/skill/group/'0/result.json').read_bytes()
    if sha256(record).hexdigest() != p['shaResult']:
        raise ValueError('Unknown exam '+key)
    return code, json.loads(record)


class Direct:
    def __init__(self, source):
        self.source = source
        self.mem = {}

    def load(self):
        self.action = worker.load_step(self.source)

    def step(self, obs):
        a = np.asarray(self.action(worker.RobotObs.from_wire(obs), self.mem), dtype=np.float64)
        if a.shape != (15,) or not np.isfinite(a).all():
            raise ValueError('Invalid action')
        return a.tolist()


@contextmanager
def local(source, skill, timeout_s):
    yield Direct(source)


def play(folder, out, envs, jobs, seeds):
    assert mujoco.__version__ == '4.2.0'
    verifier._policy_process = local
    out.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    for env in envs:
        world = spec.resolve_env(env)
        for job in jobs:
            for side in ('frozen','repair'):
                code, author = pinned(folder, f'{env}/{job}/{side}')
                result = {}
                for seed in seeds:
                    rows = []
                    for test in spec.exam_tests(job):
                        episode = verifier.simulate(code, job, test, world, seed)
                        verdict = asdict(verifier.judge(episode))
                        if verdict['error'] is not None:
                            raise ValueError(verdict['error'])
                        if seed == 1000:
                            np.savez(out/f'{env}-{job}-{side}-{test.test_id}.npz',
                                     **{k:v for k,v in episode.trace.items() if k!='joint_names'},
                                     q=episode.sim_only['qpos'], dq=episode.sim_only['qvel'])
                        rows.append(verdict)
                    result[str(seed)] = rows
                records = {str(row['seed']): row for row in author['exam']}
                passed = [all(t['passed'] for t in result[seed]) for seed in result]
                flips = [seed for seed, success in zip(result, passed) if records[seed]['passed'] != success]
                (out/f'{env}-{job}-{side}.json').write_text(json.dumps(result, allow_nan=False))
                print(env,job,side,sum(passed),'/',len(seeds),'flips',flips,'elapsed',round(time.monotonic()-start,1),flush=True)
        verifier.build_mujoco_world.__globals__['_COMPILED_CACHE'].clear()


if __name__ == '__main__':
    p=ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--env',nargs='+',choices=ALL,default=ALL)
    p.add_argument('--job',nargs='+',choices=JOBS,default=JOBS)
    p.add_argument('--seed',nargs='+',type=int,choices=spec.HIDDEN_SEEDS,default=spec.HIDDEN_SEEDS)
    a=p.parse_args()
    play(a.source.resolve(),a.output.resolve(),a.env,a.job,a.seed)
