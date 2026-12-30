"""Compare independent native runs and the browser in two different ways.

1. Run the same released controller in native Python with identical RGB.
2. Run the original native trial with its own MuJoCo 3.3.7 camera and physics.

Extract numeric evidence only. No image bytes or command streams go into the
published report. Run in a single process with one BLAS thread.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
from tempfile import TemporaryDirectory
import types

import mujoco as mj
import numpy as np

from native import POLICY, records
from same_rgb import check


def native(raw, root, case, trial, published, commands):
    row = trial['row']
    task, seed, version = row['task'], int(row['seed']), row['revision']
    arena = types.ModuleType('arena')
    arena.__file__ = str(root/'arena.py')
    exec(compile(raw['arena.py'],arena.__file__,'exec'), vars(arena))
    policy = root/'policy.py'
    policy.write_bytes(raw[POLICY[version]])
    arena.activate(policy)
    if row['shift']=='unit':
        arena.gains = lambda _: np.ones(3)
    first = []
    original = arena.step
    steps = []
    def save(m,d,cmd,pulse=None):
        steps.append(cmd.copy())
        original(m,d,cmd,pulse)
    diagnose = commands and (task in ('push','jepa') or row['error']=='ValueError velocity/state')
    if diagnose:
        arena.step=save

    def compare(k, name, rgb):
        if first:
            return
        assert k==0 and name=='head'
        expected = np.frombuffer((case/'0-head.rgb').read_bytes(),dtype=np.uint8).reshape(rgb.shape)
        delta = np.abs(rgb.astype(np.int16)-expected)
        first.append(dict(mean_abs=float(delta.mean()), within_2_fraction=float((delta<=2).mean()),
                          within_10_fraction=float((delta<=10).mean()), peak=int(delta.max())))

    try:
        host = arena.trial(task,seed,photos=compare)
        assert not host['error'] or task=='pen' and host['error']=='ValueError velocity/state', host['error']
        if diagnose:
            # Exclude warm-up and scoring holds.
            start = 10 if task=='pen' else 4
            end = start + host['steps']
            assert len(steps)==end+(0 if not host['last10'] else 25 if task=='pen' else 10)
            np.save(commands/(case.name+'.npy'), np.asarray(steps[start:end]))
    finally:
        arena.environment('jepa' if task in ('push', 'jepa') else task)[1].close()
    assert host['at']==row['at'] and host['push']==row['push']
    np.testing.assert_allclose(host['gains'],row['gains'],rtol=0,atol=1e-14)
    settled = float(np.abs(np.array(host['raw_start'])-np.array(trial['initial'])).max())
    recorded = published.get(version,{}).get((task,seed)) if row['shift']=='heldout' else None

    def summary(result):
        return dict(steps=result['steps'],passed=result['passed'],photos=len(result['shots']),
                    jump_mm=result['jump_mm'],last_ten=sum(result['last10']),
                    error=result['error'],peak=result['peak'])

    return dict(
        native=summary(host),browser=summary(row),
        native_matches_published_verdict=(host['passed']==recorded['passed']) if recorded else None,
        native_matches_browser_camera_schedule=host['shots']==row['shots'],
        settled_qpos_max_absolute=settled,first_head_RGB=first[0])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('project',type=Path)
    cli.add_argument('act',type=Path)
    cli.add_argument('capture',type=Path)
    cli.add_argument('log',type=Path,help='JSONL output from the same browser run')
    cli.add_argument('report',type=Path)
    cli.add_argument('--commands',type=Path,help='New private folder for the fixed-command diagnostic')
    args=cli.parse_args()
    if args.commands:
        args.commands=args.commands.resolve()
        args.commands.mkdir()
    if __debug__ is False:
        raise ValueError('Run with Python assertions enabled')
    assert mj.__version__=='3.3.7' and np.__version__=='1.26.4'
    sim = args.act.resolve()/'sim'
    data, seeds, expected = records(args.project.resolve(),sim)
    cases = sorted(p.parent for p in args.capture.resolve().glob('*/trial.json'))
    assert cases
    rows = [json.loads(s) for s in args.log.read_text().splitlines()]
    assert len(cases)==len(rows)
    report = dict(host=platform.system()+' '+platform.machine(),python=platform.python_version(),
                  numpy=np.__version__,mujoco=mj.__version__,runs=[])
    with TemporaryDirectory() as tmp:
        wd=Path.cwd()
        root=Path(tmp)
        (root/'scene').symlink_to(sim,target_is_directory=True)
        os.chdir(root)
        try:
            for case in cases:
                trial = json.loads((case/'trial.json').read_text())
                row = trial['row']
                entry, = (r for r in rows if all(r[k]==v for k,v in row.items()))
                action_bytes=(case/'trial.json').read_bytes().split(b'"actions":',1)[1].split(b',"initial":',1)[0]
                assert hashlib.sha256(action_bytes).hexdigest()==entry['targets_sha256']
                assert str(seeds[row['task']][row['layout']-1])==row['seed']
                same = check(data,case)
                separate = native(data,root,case,trial,expected,args.commands)
                detail = dict(case=case.name,chrome=entry['chrome'],same_RGB=same,independent=separate)
                report['runs'].append(detail)
                print(case.name, same['max_absolute'], separate['first_head_RGB']['mean_abs'],
                      separate['browser']['passed'], separate['native']['passed'], flush=True)
        finally:
            os.chdir(wd)
    args.report.write_text(json.dumps(report,indent=2)+'\n')


if __name__=='__main__':
    main()
