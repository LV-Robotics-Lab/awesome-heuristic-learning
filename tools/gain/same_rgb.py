"""Check the controller with exactly the browser's camera bytes.

Only this separate numerical test supplies fixed images. The browser obtains
all of those inputs by rendering its own live simulation.
"""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import types

import numpy as np
import mujoco as mj

from native import POLICY, records


def check(files, directory):
    trial = json.loads((directory/'trial.json').read_text())
    row = trial['row']
    scene = 'jepa' if row['task']=='push' else row['task']
    stopped = row['error']=='ValueError velocity/state'
    assert not row['error'] or stopped and scene=='pen'
    src = files[POLICY[row['revision']]]
    policy = types.ModuleType('candidate')
    exec(compile(src, 'policy.py', 'exec'), vars(policy))
    home, solve = policy.controller(scene)
    home()
    requests = []
    actions = []
    height = 720 if scene in ('cube','airpods') else 480

    def camera(name):
        k = len(actions)
        assert [k,name]==row['shots'][len(requests)]
        assert name in ('head','Lwrist','Rwrist')
        requests.append([k,name])
        raw = (directory/f'{k}-{name}.rgb').read_bytes()
        return np.frombuffer(raw,dtype=np.uint8).reshape(height,height*4//3,3)

    stream = solve(camera if scene=='jepa' else camera('head'))
    for target in stream:
        # The cube controller updates its solution vector in place.
        actions.append(target.copy())
        if stopped and len(actions)==len(trial['actions']):
            break  # Compare exactly the targets requested before the velocity stop.
    assert requests == row['shots']
    assert len(actions)==row['steps']==len(trial['actions'])
    diff = np.abs(np.array(actions)-np.array(trial['actions']))
    assert diff.shape==(len(actions),16)
    maximum = float(np.max(diff))
    assert maximum<1e-8
    return dict(case=directory.name,stopped_for_velocity=stopped,shots=len(requests),targets=len(actions),
                values=diff.size,max_absolute=maximum)


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('project',type=Path)
    cli.add_argument('act',type=Path)
    cli.add_argument('capture',type=Path)
    a=cli.parse_args()
    assert mj.__version__=='3.3.7' and np.__version__=='1.26.4'
    sim = a.act.resolve()/'sim'
    raw, _, _ = records(a.project.resolve(),sim)
    captures = sorted(p.parent for p in a.capture.resolve().glob('*/trial.json'))
    assert captures
    with TemporaryDirectory() as tmp:
        wd=Path.cwd()
        (Path(tmp)/'scene').symlink_to(sim,target_is_directory=True)
        os.chdir(tmp)
        try:
            for directory in captures:
                print(json.dumps(check(raw,directory)),flush=True)
        finally:
            os.chdir(wd)
