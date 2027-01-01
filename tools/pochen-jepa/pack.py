"""Build the five complete native MJB templates and per-seed initialization data."""
from argparse import ArgumentParser
from pathlib import Path
from random import Random
import shutil
import sys

from source import ORDER, ROOT, SITE, SPLITS, environment, inputs, sha

sys.path.insert(0, str(ROOT/'tools/jepa2265'))


def pack(checkout):
    trials = inputs(checkout)
    scene, _ = environment(checkout)
    from scene_files import Visuals, encode, save, write_model
    np = scene.np
    SITE.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(checkout/'src/lib.rs', SITE/'lib.rs.txt')
    shutil.copyfile(checkout/'LICENSE', SITE/'LICENSE-PO.txt')
    visual = Visuals()
    files = {}
    audit = {}
    for task in ORDER:
        rows = {key:r for key, (r, _) in trials.items() if r['task'] == task}
        env = scene.Scene(next(iter(rows.values())))
        model = scene._MODEL_CACHE[task]
        assert (model.nu, model.ncam, model.opt.timestep) == (14, 3, .002)
        bodies = [i for i in range(1, model.nbody)
                  if model.body_mass[i] and not model.body(i).name.startswith(('L_', 'R_'))]
        fixture = {'airpods_insertion':'case', 'marker_insertion':'cup'}.get(task)
        fixed = model.body(fixture).id if fixture else None
        metadata = dict(task=task, seed='0', objects=list(env.poses), density=bodies, fixture=fixed,
                        **visual.capture(env.m, env.d))
        # No mesh stripping. The full model, including invisible collision geometry,
        # is shared across the rows for this task.
        files[task] = dict(task=task, seed='0',
                           **write_model(SITE, task+'.bin', model, env.d, metadata))
        records = {}
        for key, row in rows.items():
            e = scene.Scene(row)
            rng = Random(row['seed'] ^ 0x5A17)
            assert scene.setup(row, rng) == e.poses
            skip = rng.getstate()[1][-1]
            assert skip < 624  # consumed 32-bit words before drawing the dynamics
            eps, cam = (.14, .00035) if e.perturbed else (.10, .00025)
            rho = np.ones(model.nbody)
            for i in bodies:
                rho[i] = rng.uniform(1-eps, 1+eps)
            friction = [rng.uniform(1-eps, 1+eps) for _ in range(model.ngeom)]
            offsets = [[rng.uniform(-cam, cam) for _ in range(2)] for _ in range(3)]
            assert e.trigger == rng.uniform(105,185) and rng.getstate() == e.rng.getstate()
            assert np.array_equal(e.m.body_mass, model.body_mass * rho)
            assert np.array_equal(e.m.body_inertia, model.body_inertia * rho[:,None])
            assert np.array_equal(e.m.geom_friction[:,0], model.geom_friction[:,0] * friction)
            assert np.array_equal(e.m.cam_pos[:,:2], model.cam_pos[:,:2] + offsets)
            pose = []
            for field, length in [('body_pos',2), ('body_quat',4)]:
                a, b = getattr(model, field).copy(), getattr(e.m, field)
                if fixed is not None:
                    a[fixed,:length] = b[fixed,:length]
                    pose += a[fixed,:length].tolist()
                assert np.array_equal(a, b)
            assert np.array_equal(e.d.qpos[:16], env.d.qpos[:16])
            for field in ('ctrl', 'mocap_pos', 'mocap_quat'):
                assert np.array_equal(getattr(e.d,field), getattr(env.d,field))
            noise = e.noise.bit_generator.state
            assert noise['bit_generator'] == 'PCG64' and noise['has_uint32'] == 0
            pcg = [str(noise['state'][k]) for k in ('state', 'inc')]
            extra = None
            if task == 'cube_turn':
                p = e.poses['cube'][0]
                extra = [p.real, p.imag]
            elif task == 'airpods_insertion':
                extra = scene.mate_side(row)
            elif e.shift:
                n = e.shift['block']
                extra = [n, e.initial_x, e.poses[n][0].real, *e.shift['new_offset']]
            records[key] = [str(row['seed']), e.d.qpos[16:].tolist(), pose, skip, pcg, extra]
            # Separate test digests. These are never requested by the player.
            h = [e.m.body_mass, e.m.body_inertia, e.m.body_pos, e.m.body_quat, e.m.geom_friction,
                 e.m.cam_pos, e.d.qpos, e.d.ctrl, e.d.mocap_pos, e.d.mocap_quat,
                 [e.trigger]+[rng.uniform(-.65,.65) for _ in range(4)]]
            cr = e.camera_rng
            ambient, diffuse = ((.42,.62),(.32,.44)) if e.perturbed else ((.45,.58),(.34,.41))
            h += [[cr.uniform(*ambient) for _ in range(3)] + [cr.uniform(*diffuse)]]
            audit[key] = sha(b''.join(np.asarray(a, dtype='<f8').tobytes() for a in h))
        assert len(records) == 600
        files[task]['starts'] = save(SITE/(task+'-starts.bin'), encode(records))
        print(task, len(records), 'starts verified', flush=True)
    files['mesh'] = visual.dump(SITE)
    raw = encode(files)
    (SITE/'files.json').write_bytes(raw)
    table = {s:''.join(str(ORDER.index(trials[f'{s}-{i}'][0]['task'])) for i in range(1000))
             for s in SPLITS}
    (SITE/'starts.js').write_text('// Task names and row membership. No scores or actions.\n'
        + 'export const tasks='+encode(ORDER).decode()+';\n'
        + 'export const groups='+encode(table).decode()+';\n'
        + "export const manifest='"+sha(raw)+"';\n")
    return audit


if __name__ == '__main__':
    ap = ArgumentParser(description=__doc__)
    ap.add_argument('checkout', type=Path)
    ap.add_argument('--audit', type=Path, help='Write test digests to this temporary JSON file.')
    args = ap.parse_args()
    hashes = pack(args.checkout)
    if args.audit:
        args.audit.write_bytes(__import__('json').dumps(hashes, sort_keys=True).encode())
