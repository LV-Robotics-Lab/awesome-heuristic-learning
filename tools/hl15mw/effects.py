"""Offline split tests. Feed live RGB into CPython, then live actions into native physics."""
import argparse
import csv
import json
from pathlib import Path
from itertools import groupby
import importlib

import envpool
import numpy as np

from native import actor, key, sha


def same_physics(task, seed, commands):
    env = envpool.make_gymnasium('MetaWorld/' + task + '-v3', num_envs=1, num_threads=1,
                                 seed=[seed], render_mode='rgb_array', render_width=384, render_height=384)
    try:
        hits = []
        obs, _ = env.reset()
        position = [obs[0, 4:7].copy()]
        for action in commands:
            obs, reward, term, trunc, info = env.step(action[None])
            hits.append(bool(info['success'][0]))
            position.append(obs[0, 4:7].copy())
        assert len(hits) == 500
        return hits.index(True) + 1 if any(hits) else None, hits[-1], np.asarray(position), hits
    finally:
        env.close()


def inspect(r, live, sim, init, folder):
    task, kind, i, seed = [r[k] for k in ('task', 'kind', 'index', 'seed')]
    ident = key(task, kind, i)

    def read(suffix):
        return (folder / (ident + suffix)).read_bytes()

    # Replay only in the test process. The browser never reads these fixtures.
    direct = np.frombuffer(read('.f32'), '<f4').reshape(500, 4)
    actions = np.frombuffer(read('.live.f32'), '<f4').reshape(500, 4)
    assert sha(actions.tobytes()) == live['liveHash']
    dif = np.flatnonzero(np.any(direct != actions, axis=1))
    assert live['publishedMatch'] and r['exact'] and not live['error']
    frames = iter((camera, step, j) for j, (step, camera, role, mae) in enumerate(
        f for f in live['rgb'] if f[2] == 'policy'))

    def reader(cam=0):
        camera, expected, j = next(frames)
        assert (int(cam), t) == (camera, expected), (task, t, cam)
        return np.frombuffer(read(f'.{j}.live.rgb'), 'uint8').reshape(384, 384, 3).copy()

    ctrl = init(task)
    gen = ctrl.actions(reader)
    outputs = []
    for t in range(500):
        outputs.append(next(gen).copy())
    assert not ctrl.last_error and next(frames, None) is None
    delta = np.max(abs(np.asarray(outputs) - actions))
    before = np.frombuffer(read('.f64'), '<f8').reshape(501, 18)[:, 4:7]
    first, last, after, status = same_physics(task, seed, actions)
    original = r['native']
    record = dict(task=task, group=kind, trial=i, seed=seed,
        native_first=original['first'], native_final=int(original['last']),
        wasm_native_first=sim['first'] or None, wasm_native_final=int(sim['last']),
        native_live_first=first, native_live_final=int(last),
        live_first=live['first'], live_final=int(live['last']),
        wasm_native_step_differences=sim['mismatch'],
        wasm_native_object_max_m=sim['maxObject'],
        native_live_step_differences=sum(bit != (i in r['ticks']) for i, bit in enumerate(status, 1)),
        live_step_differences=live['tickDiff'],
        first_changed_action=int(dif[0])+1 if dif.size else None, changed_actions=dif.size,
        cpython_live_rgb_max=float(delta), max_native_z=before[:, 2].max(), max_native_live_z=after[:, 2].max())
    snapshots = json.loads(read('.marks.json'))
    marks = [m for m in snapshots if m.get('locate')]
    if r['marks'] and marks:
        p = r['marks'][0][1]
        q = marks[0]['locate']
        for j,name in enumerate(('source', 'target')):
            for a, axis in enumerate(('x','y')):
                record[f'native_{name}_{axis}_m'] = p[j][a]
                record[f'live_{name}_{axis}_m'] = q[j][a]
            record[f'{name}_difference_mm'] = np.linalg.norm(np.array(q[j])-p[j])*1000

    if task == 'Basketball' and r['marks'] and marks:
        policy = importlib.import_module('policy')
        img = next(i for i in r['images'] if i['reason'] == 'policy')
        assert img['camera'] == 0
        native_image = (folder / (img['sha'] + '.rgb')).read_bytes()
        assert sha(native_image) == img['sha']
        for name, pixels, centre in [('native', native_image, p[0]), ('live', read('.0.live.rgb'), q[0])]:
            image = np.frombuffer(pixels, 'u1').reshape(384, 384, 3)
            components = policy.vision(image)['orange']
            biggest = components[0]
            assert np.allclose(policy.world(biggest, .032), centre, rtol=0, atol=1e-12)
            record[name + '_orange_areas_px'] = ' '.join(str(v[0]) for v in components)
            record[name + '_orange_centre_x_px'] = biggest[1]
            record[name + '_orange_centre_y_px'] = biggest[2]
    if task == 'StickPull':
        # Two camera looks can occur while the generator prepares a single
        # command. Compare its final estimate at the same completed step only.
        for name in ['cap', 'tip']:
            left = {int(t): pair[name] for t, pair in r['estimates'].items() if pair.get(name) is not None}
            right = {pair['k']: pair[name] for pair in snapshots if pair.get(name) is not None}
            record[name + '_native_steps'] = ' '.join(map(str, left))
            record[name + '_live_steps'] = ' '.join(map(str, right))
            aligned = sorted(set(left) & set(right))
            if aligned:
                diff = {t: float(np.linalg.norm(np.asarray(left[t]) - right[t]))*1000 for t in aligned}
                record[name + '_first_common'] = aligned[0]
                record[name + '_first_error_mm'] = diff[aligned[0]]
                record[name + '_max_error_mm'] = max(diff.values())
        record['live_first_loss'] = live['loss']['k'] if live['loss'] else None
        for phase, v in [('loss', live['loss']['status'] if live['loss'] else None), ('final', live['terminal'])]:
            if not v:
                continue
            record['live_' + phase + '_gap_m'] = v['gap']
            record['live_' + phase + '_inserted'] = int(v['inserted'])
            for axis, distance in zip('xyz', v['tipOffset'], strict=True):
                record['live_' + phase + '_tip_' + axis + '_m'] = distance
    record['live_action_sha256'] = live['liveHash']
    return record


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source', type=Path)
    cli.add_argument('folder', type=Path)
    cli.add_argument('live', type=Path)
    cli.add_argument('dynamics', type=Path)
    cli.add_argument('output', type=Path)
    args = cli.parse_args()

    def records(path):
        return list(map(json.loads, path.read_text().splitlines()))

    native = records(args.folder / 'reference.jsonl')
    rows = []
    for phase, checks in groupby(zip(native, records(args.live), records(args.dynamics), strict=True),
                                  key=lambda group: group[0]['kind']):
        with actor(args.source, phase == 'timed') as make:
            for n, live, sim in checks:
                for name in ['task','seed','kind','index']:
                    assert n[name] == live[name] == sim[name]
                result = inspect(n, live, sim, make, args.folder)
                rows.append(result)
                print(phase, result['task'], result['trial'], result['native_first'], result['wasm_native_first'],
                      result['native_live_first'], result['live_first'], result['cpython_live_rgb_max'])
    with args.output.open('w') as out:
        cols = list(dict.fromkeys(k for r in rows for k in r))
        w = csv.DictWriter(out, fieldnames=cols, lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


if __name__ == '__main__':
    main()
