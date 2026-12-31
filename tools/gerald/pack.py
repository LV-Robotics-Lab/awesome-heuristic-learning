"""Compile one collision template per task and verify the 7,500 released placements."""
import argparse
import json
from pathlib import Path
import sys
import tempfile

import mujoco as mj
import numpy as np

from material import ROOT, CASES, SPECS, checked, environment, sha, split, unpack

OUT = ROOT/'docs/lab/gerald'
sys.path.insert(0, str(OUT))
sys.path.insert(0, str(ROOT/'tools/jepa2265'))
from randomize import draws
from scene_files import Visuals, encode, observe_xml, reduce, save, write_model

ORDER = ['jepa', 'cube_turn', 'marker_insertion', 'airpods_insertion', 'jepa_perturbation']
SKIP = dict(zip(ORDER, (-4, 1, 4, 2, -4)))


def placement(env, ref, dims):
    """The packed row stores coordinates, never an action, observation or target label."""
    m, d = env.m, env.d
    seed = str(env.row['seed'])
    bodies = dims['objects']
    mass, friction, cameras, trigger, state = draws(
        seed, dims['skip'], len(bodies), m.ngeom, m.ncam)
    assert trigger == env.trigger and env.rng.getstate() == state
    # Apply the same model edits that start.js will perform in WASM.
    rho = np.ones(ref.nbody)
    rho[bodies] = mass
    assert np.array_equal(m.body_mass, ref.body_mass * rho)
    assert np.array_equal(m.body_inertia, ref.body_inertia * rho[:, None])
    assert np.array_equal(m.geom_friction[:, 0], ref.geom_friction[:, 0] * friction)
    assert np.array_equal(m.geom_friction[:, 1:], ref.geom_friction[:, 1:])
    assert np.array_equal(m.cam_pos[:, :2], ref.cam_pos[:, :2]+np.reshape(cameras, (-1, 2)))
    assert np.array_equal(m.cam_pos[:, 2], ref.cam_pos[:, 2])
    pose = []
    fixture = dims['fixture']
    if fixture is not None:
        pose = [*m.body_pos[fixture,:2], *m.body_quat[fixture]]
    for attr, limit in [('body_pos', 2), ('body_quat', 4)]:
        a, b = getattr(ref, attr).copy(), getattr(m, attr)
        if fixture is not None:
            a[fixture, :limit] = b[fixture, :limit]
        assert np.array_equal(a, b)
    # The first 16 positions are the two parked grippers. Nonzero pose
    # components are saved at native float64 precision, including quaternions.
    assert d.qpos[:16].tolist() == dims['home'] and d.ctrl.tolist() == dims['ctrl']
    assert d.mocap_pos.flatten().tolist() == dims['mocap']
    assert d.mocap_quat.flatten().tolist() == dims['mocap_q']
    values = [seed, d.qpos[16:].tolist(), pose]
    if env.task == 'cube_turn':
        p = env.poses['cube'][0]
        values.append([p.real, p.imag])
    if env.shift:
        name = env.shift['block']
        values.append([name, env.initial_x, env.poses[name][0].real, *env.shift['new_offset']])
    return values


def build(brian, source, meshpath):
    if mj.__version__ != '4.2.0':
        raise ValueError('Use MuJoCo 4.2.0')
    frozen = source/'results/five'
    seals = json.loads(checked(frozen/'seal.json',
                               '1b49e4c29973d52e869b04744b40cecad10e2edaa741d36289ca516558813eb2'))
    plans = {k: json.loads(checked(frozen/f'{k}.plan', v)) for k, v in seals.items()}
    OUT.mkdir(exist_ok=True, parents=True)
    (OUT/'LICENSE-Gerald.txt').write_bytes(checked(source/'LICENSE',
        '777e5d4c88413400b2db65c93036957788a3634156c6ccad9e0d48ce39e5ffea'))
    for revision in SPECS:
        raw, _ = unpack(source, revision)
        (OUT/f'{revision}.bin').write_bytes(raw)
    files = {}
    index = {key: ''.join(str(ORDER.index(row['task'])) for row in group['rows'])
             for key, group in plans.items()}
    mesh = Visuals()
    with environment(brian, source) as scene:
        for task in ORDER:
            scene._MODEL_CACHE.clear()
            start = CASES[task][0]
            row0 = plans['orig']['rows'][start]
            assert row0['task'] == task
            scene.ANGLE, scene.EXTRA = plans['orig']['range']
            e, xml = observe_xml(lambda: scene.Scene(row0))
            ref = scene._MODEL_CACHE[task]
            visuals = mesh.capture(e.m, e.d)
            bodies = [i for i in range(1, ref.nbody) if not ref.body(i).name.startswith(('L_', 'R_'))
                      and ref.body_mass[i]]
            fixture = {'marker_insertion':'cup', 'airpods_insertion':'case'}.get(task)
            dims = dict(skip=SKIP[task], objects=bodies, fixture=ref.body(fixture).id if fixture else None,
                        home=e.d.qpos[:16].tolist(), ctrl=e.d.ctrl.tolist(),
                        mocap=e.d.mocap_pos.flatten().tolist(), mocap_q=e.d.mocap_quat.flatten().tolist())
            model = reduce(xml, ref, e.d, False)
            args = dict(task=task, seed='0', objects=list(e.poses), density=bodies, skip=SKIP[task],
                        fixture=dims['fixture'])
            info = write_model(OUT, task+'.bin', model, e.d, {**args, **visuals})
            files[task] = {**info, 'task':task, 'seed':'0'}
            records = {}
            for name, plan in plans.items():
                scene.ANGLE, scene.EXTRA = plan['range']
                block = {}
                for i, row in enumerate(plan['rows']):
                    if row['task'] != task:
                        continue
                    sample = scene.Scene(row)
                    values = placement(sample, ref, dims)
                    if fixture == 'case':
                        values.append(scene.mate_side(row))
                    block[str(i)] = values
                assert len(block) == 500
                records[name] = block
            files[task]['starts'] = save(OUT/(task+'-starts.bin'), encode(records))
            print(task, 'verified', sum(map(len, records.values())), flush=True)
    with tempfile.TemporaryDirectory() as d:
        generated = mesh.dump(Path(d))
    baseline = json.loads(meshpath.read_text())['mesh']
    if generated != baseline:
        raise ValueError('Mismatched triangle buffers')
    files['mesh'] = {**generated, 'name':'../jepa2265/'+generated['name']}
    raw = encode(files)
    (OUT/'files.json').write_bytes(raw)
    text = ('// Frozen plan membership. Digits identify tasks only.\n'
            + 'export const order='+json.dumps(ORDER)+';\n'
            + 'export const featured='+json.dumps(CASES)+';\n'
            + 'export const membership='+json.dumps(index)+';\n'
            + "export const manifest='"+sha(raw)+"';\n")
    (OUT/'plans.js').write_text(text)
    print('files.json', sha(raw))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('brian', type=Path)
    ap.add_argument('gerald', type=Path)
    ap.add_argument('--mesh', type=Path, default=ROOT/'docs/lab/jepa2265/files.json')
    args = ap.parse_args()
    build(args.brian, args.gerald, args.mesh)
