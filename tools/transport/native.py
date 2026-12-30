"""Run the Transport policies in the standard, four-agent VMAS 1.5.2 simulator."""
import argparse
import csv
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import torch
import vmas
from vmas.scenarios.transport import HeuristicPolicy

REVISION = '1eee18e784b768a96a762386da5f245502f4fa72'
PANELS = ((50, 7201), (50, 7202), (50, 7203), (70, 9300))
METHODS = ('hold','vmas')
N, LIMIT = 128, 1900
PROGRAM_SHA = '9433b58b6d5eeec04c2b24d8ff1ee4e595f10901e74d98d42cf7da0ea511dec9'
TABLE_SHA = '157caf52cfdfd7e2225fb19a5713573660971eb8dd163e28afa43f6983f7aab8'
SIM = {
    'scenarios/transport.py': '0c1dff43cb46b351d7180c6cfcde1a14cff231d85563a03895a57dae8efd8aaa',
    'simulator/core.py': '39dcb2fdec5e8aaa3e7db9741314130c383d4757b40db027f011c65fabd7cbe9',
    'simulator/physics.py': 'f7511aaa03a33c3acd4467409c505d9229604c8bb7225dbd3d3cb4ca3c25c317',
    'simulator/environment/environment.py': 'f841c2ad5a2f6922f8b1a827931250110475dd0e8b1577d541d20f9c9017e0a7',
    'simulator/utils.py': '322b5e256ae8a5acd0c09fc71cb28d57c748aaf5cc53f9a62eb8e361c9703ad8',
}


def checked(file, digest):
    data = file.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f'Different source at {file}')
    return data


def sources(checkout):
    if vmas.__version__ != '1.5.2':
        raise ValueError('Expected VMAS 1.5.2')
    for filename, digest in SIM.items():
        checked(Path(vmas.__file__).parent / filename, digest)
    path = checkout / 'extensions/transport'
    text = checked(path/'policy.py', PROGRAM_SHA)
    checked(path/'scores.csv', TABLE_SHA)
    scope = {}
    exec(compile(text, 'policy.py', 'exec'), scope)
    with (path/'scores.csv').open(newline='') as f:
        rows = list(csv.DictReader(f))
    index = {(int(r['mass']), int(r['seed']), int(r['episode']), r['method']): r for r in rows}
    expected = {(m, s, i, k) for m, s in PANELS for i in range(N) for k in METHODS}
    assert set(index) == expected and len(index) == len(rows)
    return scope['Team'], index


def stack(world):
    entities = [*world.agents, world.landmarks[1]]
    return torch.cat([t for e in entities for t in (e.state.pos, e.state.vel)], dim=1).numpy()


def verify_world(env, mass):
    w = env.world
    goal, box = w.landmarks
    assert w.batch_dim == N and w.dt == 0.1 and w._substeps == 1
    assert w._drag == .25 and w._collision_force == 100 and w._contact_margin == .001
    assert w._x_semidim == w._y_semidim == 1.21
    assert len(w.agents) == 4 and box.mass == mass and box.movable and not box.rotatable
    assert box.shape.width == box.shape.length == .15 and not box.shape.hollow
    assert goal.shape.radius == .15 and not goal.collide and not goal.movable
    for a in w.agents:
        assert a.mass == 1 and a.shape.radius == .03 and a.u_multiplier == .6 and a.u_range == 1
        assert a.v_range is None and a.max_speed is None and a.max_f is None and a.f_range is None


def batch(team, mass, seed, method, directory, trajectories):
    env = vmas.make_env('transport', num_envs=N, device='cpu', seed=seed, package_mass=mass,
                        continuous_actions=True)
    verify_world(env, mass)
    obs = env.reset(seed=seed)
    assert all(o.dtype == torch.float32 and o.shape == (N, 11) for o in obs)
    goal = env.world.landmarks[0].state.pos.numpy()
    start = stack(env.world)
    assert np.all(start.reshape(N, 5, 4)[:, :, 2:] == 0.)
    initial = np.concatenate((start.reshape(N, 5, 4)[:, :, :2].reshape(N, 10), goal), axis=1)
    actor, base = team('hold'), HeuristicPolicy(continuous_action=True)
    done = np.zeros(N, dtype=bool)
    steps = np.zeros(N, dtype=np.uint32)
    reward = np.zeros(N, dtype=np.float64)
    snapshots = {}
    if trajectories:
        trace = np.zeros((LIMIT + 1, N, 30), dtype='<f4')
        trace[0, :, :20] = start
    for t in range(LIMIT):
        if method == 'hold':
            output = actor.act(torch.stack(obs, dim=1).numpy(), t)
            actions = [torch.from_numpy(output[:, i, :].copy()).float() for i in range(4)]
        else:
            actions = [base.compute_action(o, a.u_range) for o, a in zip(obs, env.world.agents)]
        obs, rewards, success, _ = env.step(actions)
        assert all(torch.equal(rewards[0], r) for r in rewards[1:])
        score = rewards[0].numpy()
        reached = success.bool().numpy()
        if trajectories:
            trace[t, :, 20:28] = torch.cat(actions, dim=1).numpy()
            trace[t + 1, :, :20] = stack(env.world)
            trace[t + 1, :, 28] = score
            trace[t + 1, :, 29] = reached
        reward += np.where(done, 0., score)
        steps += ~done
        done |= reached
        if t + 1 in (200, 600, 1300):
            snapshots['r'+str(t+1)] = reward.copy()
    if trajectories:
        assert np.isfinite(trace).all()
        with (directory / f'{mass}-{seed}-{method}.f32').open('xb') as out:
            trace.transpose(1, 0, 2).copy().tofile(out)
    rows = [dict(mass=mass, seed=seed, episode=i, method=method, done=int(done[i]), steps=int(steps[i]),
                 reward=reward[i], **{k: v[i] for k, v in snapshots.items()}) for i in range(N)]
    return initial, rows


def main(checkout, output, trajectories, probe):
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    team, scores = sources(checkout)
    output.mkdir(parents=True, exist_ok=True)
    rows = []
    for original_mass, seed in PANELS:
        mass = 120-original_mass if probe else original_mass
        starts = None
        for method in METHODS:
            initial, results = batch(team, mass, seed, method, output, trajectories)
            if starts is None:
                starts = initial
                with (output / f'starts-{seed}.json').open('x') as f:
                    json.dump(starts.tolist(), f, separators=(',', ':'), allow_nan=False)
            assert np.array_equal(starts, initial)
            for r in results:
                if not probe:
                    record = scores[mass, seed, r['episode'], method]
                    for key in ('done', 'steps','reward','r200','r600','r1300'):
                        if r[key] != float(record[key]):
                            raise ValueError(f'{mass} {seed} {method} run {r["episode"]} {key}: '
                                             f'{r[key]} vs {record[key]}')
                rows.append(r)
            print(mass, seed, method, 'by 1300', sum(q['done'] and q['steps'] <= 1300 for q in results),
                  'by 1900', sum(q['done'] for q in results), 'steps',sum(q['steps'] for q in results), flush=True)
    with (output/'native.csv').open('x', newline='') as f:
        writer = csv.DictWriter(f, list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--trajectories', action='store_true')
    parser.add_argument('--probe', action='store_true', help='Exchange box masses for the same starts')
    main(**vars(parser.parse_args()))
