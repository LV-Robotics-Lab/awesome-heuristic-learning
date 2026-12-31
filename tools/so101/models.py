"""Read the physical model immediately after the author's seeded bench() returns.
Invoked natively and with the same source inside the browser verifier.
"""
import atexit
import json
import sys


def sample(module, seed, value):
    """Stop the verifier at bench creation. Do not take a camera image."""
    import numpy as np
    from sim import stack, swap
    callback = module.bench
    info = {}

    class Finished(BaseException):
        pass

    def inspect(*a, **kw):
        w, robot = callback(*a, **kw)
        try:
            m = getattr(w.model, 'raw', w.model)
            opt = m.opt
            for key in ('impratio', 'timestep', 'iterations', 'noslip_iterations', 'noslip_tolerance', 'tolerance'):
                info['opt.'+key] = float(getattr(opt, key))
            for key in (
                'body_mass body_inertia body_pos body_quat '
                'geom_type geom_size geom_friction geom_pos geom_quat geom_contype geom_conaffinity geom_condim '
                'geom_solref geom_solimp jnt_range dof_frictionloss dof_damping dof_armature '
                'actuator_gainprm actuator_biasprm actuator_forcelimited actuator_forcerange '
                'cam_pos cam_quat cam_fovy'
            ).split():
                x = getattr(m, key)
                if hasattr(x, 'to_py'):
                    x = x.to_py()
                info[key] = np.asarray(x).ravel().tolist()
            info['cameraCorrection'] = robot.cam.correction.ravel().tolist()
            info['offset'] = w.offset.ravel().tolist()
            info['period'] = w._sub
        finally:
            w.close()
            atexit.unregister(w.close)
        raise Finished

    module.bench = inspect
    try:
        if module is stack:
            stack.trial(seed, drift=value)
        else:
            swap.trials(seed, gap=value)
    except Finished:
        return info
    finally:
        module.bench = callback


def config():
    from sim import stack, swap
    return json.dumps({name: sample(module, seed, value) for name, module, seed, value in [
        ('swap-0', swap, 0, None), ('swap-1-0.15', swap, 1, 0.15),
        ('stack-0', stack, 0, 2.0), ('stack-1-5', stack, 1, 5.0)]}, allow_nan=False)


if __name__ == '__main__' and sys.platform != 'emscripten':
    from pathlib import Path
    from prepare import HERE, sha
    source = Path(sys.argv[1]).resolve()
    for name, digest in json.loads((HERE/'upstream.json').read_text()).items():
        assert sha((source/name).read_bytes()) == digest
    for name in ('rustypot', 'google', 'dotenv', 'serial', 'gso101.real', 'gso101.service', 'gso101.brain', 'gso101.record'):
        sys.modules[name] = None
    sys.path.insert(0, str(source))
    print(config())
