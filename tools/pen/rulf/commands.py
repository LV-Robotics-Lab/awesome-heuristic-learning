
"""Hash all 44 actuator channels in each native trial, including the idle ones."""
from hashlib import sha256
from pathlib import Path
import argparse
import importlib.util
import json
import sys


def load(folder):
    for name, digest in [
        ('run.py', '7af12e35f4e3e04a11c8bd81719577a4aa8fe8655b3c893bbd7aef25b02816fd'),
        ('flows.py', '012d4e78020d93d5e08d234b89ba4591b89cf818001c2217983776419bceed22'),
        ('release.json', 'f52f8706e3f149a099a28a568873eec09d7a72a249d61ddfcb97dc097c26a1cb'),
    ]:
        if sha256((folder / name).read_bytes()).hexdigest() != digest:
            raise ValueError(name)
    spec = importlib.util.spec_from_file_location('frozen', folder / 'run.py')
    run = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(run)
    release, _ = run.release_data(True)
    return run, release


def observe(folder, references):
    if sys.flags.optimize:
        raise ValueError('Use an interpreter with assertions enabled.')
    run, release = load(folder)
    sim, _ = run.engine()
    original_start, original_step = sim.Guard.start, sim.mj.mj_step
    live = None
    targets = []

    def start(world, seed):
        nonlocal live
        live = world.data
        return original_start(world, seed)

    def step(m, d):
        if d is live:
            command = d.ctrl.tobytes()
            if len(command) != 44*8:
                raise ValueError('Bad actuator shape')
            if len(targets) % 4 and command != targets[-1]:
                raise ValueError('Targets changed before the next control tick')
            targets.append(command)
        return original_step(m, d)

    try:
        sim.Guard.start, sim.mj.mj_step = start, step
        results = {}
        for version in ['v2', 'v1']:
            program = run.Program(folder, release, version)
            rows = json.loads((references / f'native-{version}.json').read_text())['runs']
            for row in rows:
                targets.clear()
                pair, scene, seed = [row[k] for k in ('pair', 'scene', 'seed')]
                record = run.trial(sim, program, pair, scene, seed, None)
                if json.loads(run.encode(record)) != row:
                    raise ValueError('Logging changed a native trial.')
                key = f'{scene}-{pair}'
                if len(targets) != (12000 if row['final'] == row['base'] else 24000):
                    raise ValueError('Bad control duration')
                for label, commands in [('base', targets[:12000]), (version, targets[-12000:])]:
                    digest = sha256(b''.join(commands[::4])).hexdigest()
                    if results.setdefault(key+'-'+label, digest) != digest:
                        raise ValueError('Different baselines')
        if len(results) != 18:
            raise ValueError('Incomplete native comparison')
        return results
    finally:
        sim.Guard.start, sim.mj.mj_step = original_start, original_step


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runner', type=Path)
    parser.add_argument('references', type=Path)
    args = parser.parse_args()
    data = observe(args.runner.resolve(), args.references.resolve())
    with (args.references / 'commands.json').open('x') as fp:
        json.dump(data, fp, sort_keys=True, indent=2)
        fp.write('\n')
