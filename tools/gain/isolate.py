"""Offline diagnostic for letters and the early velocity stop.

Hold each previously computed command sequence fixed while changing the
physics backend. No policy is scored here. No camera observations, motor
targets or replay routine from this script are used by the public demo.
"""
import argparse
import json
import os
from pathlib import Path
import types
from tempfile import TemporaryDirectory
import numpy as np
import mujoco as mj
from native import records, POLICY


def test(raw, case, trial, root, commands, seeds):
    row = trial['row']
    task=row['task']
    assert task in ('push','jepa','pen')
    seed = int(row['seed'])
    assert seed==seeds[task][row['layout']-1]
    policy = types.ModuleType('candidate')
    exec(compile(raw[POLICY[row['revision']]],'policy.py','exec'),vars(policy))
    home = policy.controller('jepa' if task=='push' else task)[0]()
    arena = types.ModuleType('arena')
    arena.__file__=str(root/'arena.py')
    exec(compile(raw['arena.py'],arena.__file__,'exec'),vars(arena))
    out=dict(case=case.name)
    sources = {
        'browser_commands': np.array(trial['actions']),
        'native_commands': np.load(commands/(case.name+'.npy'),allow_pickle=False)
    }
    for label, targets in sources.items():
        assert targets.ndim==2 and targets.shape[1]==16 and np.isfinite(targets).all()
        if task=='pen':
            # Compare only the common prefix up to the observed velocity stop.
            # No synthetic command, camera, trial result or scoring hold.
            m = mj.MjModel.from_xml_path('scene/pen.xml')
            d, *_ = arena.setup(m,task,seed,home)
            stop = None
            peak = 0.
            length = min(len(x) for x in sources.values())
            for k, cmd in enumerate(targets[:length], start=1):
                arena.step(m,d,cmd)
                peak = max(peak,float(np.max(abs(d.qvel))))
                if peak>50:
                    stop = k
                    break
            out[label]=dict(commands_checked=k,velocity_stop=stop,peak=peak)
            continue
        m = mj.MjModel.from_xml_path('scene/jepa.xml')
        # Only the physics and scoring parts of the verified trial are active.
        # The supplied commands consume no images and request no renderer.
        arena.environment = lambda _: (m,None,home.copy(),lambda ignored: iter(targets))
        r=arena.trial(task,seed)
        assert r['shots']==[]
        assert r['at']==row['at'] and r['push']==row['push']
        assert r['error'] or r['steps']==len(targets)
        out[label]=dict(steps=r['steps'],score_check=r['passed'],checks=sum(r['last10']),
                         jump_mm=r['jump_mm'],peak=r['peak'],error=r['error'])
    x,y=sources.values()
    if x.shape==y.shape:
        out['peak_target_gap']=float(np.max(np.abs(x-y)))
    return out


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('project',type=Path)
    cli.add_argument('act',type=Path)
    cli.add_argument('capture',type=Path)
    cli.add_argument('commands',type=Path)
    cli.add_argument('report',type=Path)
    args=cli.parse_args()
    assert mj.__version__ in ('3.3.7','4.2.0')
    sim=args.act.resolve()/'sim'
    commands=args.commands.resolve()
    raw,seeds,_=records(args.project.resolve(),sim)
    cases=sorted(p.parent for p in args.capture.resolve().glob('*/trial.json')
                 if (commands/(p.parent.name+'.npy')).is_file())
    assert cases
    report=dict(mujoco=mj.__version__,numpy=np.__version__,
        protocol='Physics-only diagnostic with fixed commands. No policy receives feedback in this test.', runs=[])
    with TemporaryDirectory() as tmp:
        wd=Path.cwd()
        root=Path(tmp)
        (root/'scene').symlink_to(sim,target_is_directory=True)
        os.chdir(root)
        try:
            for case in cases:
                trial=json.loads((case/'trial.json').read_text())
                item=test(raw,case,trial,root,commands,seeds)
                report['runs'].append(item)
                for key in ('browser_commands','native_commands'):
                    column = item[key]
                    print(case.name,key,column.get('score_check',column.get('velocity_stop')))
        finally:
            os.chdir(wd)
    args.report.write_text(json.dumps(report,indent=2)+'\n')


if __name__=='__main__':
    main()
