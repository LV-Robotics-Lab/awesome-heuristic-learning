"""Run the original evaluator in a single process, with one temporary NPZ per trial.

Use a clean Python 3.11 environment with the pinned docklab requirements.
The captured control and state streams stay outside the served tree.
"""
import argparse
import hashlib
import json
from pathlib import Path
import platform
import sys
from tempfile import TemporaryDirectory

FILES = {
    'locked.json': 'f69f3800251d9f427f21de5ce636412b39e17a706fb612ae3e496950df40ce17',
    'explained.py': '21019d7cc6f54c2dcbe101144abb9113fbdf4af62be27dc481b901cf8983c2d0',
    'results/demo/499/3.npz': '419731c77949060db4338bd6ecc952051bef5339751c01fe6f1925f3545ac2b5',
    'results/demo/499/trials.jsonl': '49b6ddfab0ac3abb9f1936455945ff2518604ce48759cf3b370b167b095eda56',
    'results/test/499/trials.jsonl': '3374a32c81da99dc1494bc7425f2197cae158daefcff6bdaa626f03040a58ba3',
    'results/stress/499/trials.jsonl': 'c5e27746c947b5ac40c94368bb6b1d72a340247e7129670c30f944feb657920a',
    'results/dev/499/trials.jsonl': '90382c6b135e79c37a39b54268854cfe7bdeac5614f3b8962dc0cb6903e37700'
}


def checked(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
        raise ValueError('Unexpected release bytes in '+str(path))


def original(project):
    root=project.resolve()/'docklab/characters'
    for path, sha in FILES.items():
        checked(root/path,sha)
    locked=json.loads((root/'locked.json').read_text())
    for name, sha in locked['files'].items():
        checked(root/name,sha)
    rows={}
    for split,ok in [('demo',1),('test',499),('stress',112),('dev',219)]:
        folder=root/'results'/split/'499'
        runs=[json.loads(x) for x in (folder/'trials.jsonl').read_text().splitlines()]
        start,n,hard=locked[split]
        assert [r['seed'] for r in runs]==list(range(start,start+n))
        assert sum(r['ok'] for r in runs)==ok
        assert all(r['version']==499 and r['steps']%10==0 and r['steps']<=40000 for r in runs)
        for r in runs:
            if r['seed'] in rows:
                assert r==rows[r['seed']]
            rows[r['seed']]=r
    return root,locked,rows


def execute(project,out,splits):
    if not __debug__:
        raise ValueError('Enable Python assertions.')
    root,locked,rows=original(project)
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(root))
    import numpy as np
    import mujoco as mj
    import explained
    import score
    assert np.__version__=='2.3.3' and mj.__version__=='3.2.7' and sys.version_info[:2]==(3,11)
    out.mkdir(parents=True,exist_ok=False)
    versions={'python':platform.python_version(),'host':platform.system()+' '+platform.machine(),
              'numpy':np.__version__,'mujoco':mj.__version__}
    (out/'host.json').write_text(json.dumps(versions))
    explained.verify()
    seen=set()
    with TemporaryDirectory() as tmp:
        trace=Path(tmp)/'trial.npz'
        for split in splits:
            start,n,hard=locked[split]
            matches=passes=commands=0
            for seed in range(start,start+n):
                if seed in seen:
                    continue
                seen.add(seed)
                trial=score.measure((root/'policy499.py',seed,hard,trace,499))
                assert trial['seed']==seed
                with np.load(trace,allow_pickle=False) as saved:
                    ctrl=saved['ctrl']
                    count,dim=ctrl.shape
                    assert dim==6 and count*10==trial['steps']
                    assert np.isfinite(ctrl).all() and np.isfinite(saved['qpos']).all()
                    # Independent arithmetic check on the measured encoder feedback.
                    q=saved['qpos']
                    reads=[]
                    def lift():
                        reads.append(k)
                        assert k>0
                        return float(q[k-1,2])
                    simple=explained.play(saved['eye'].copy(),lift)
                    ref=np.empty_like(ctrl)
                    ear=np.empty(count,dtype=int)
                    for k in range(count):
                        ear[k],ref[k]=next(simple)
                    k=count
                    if not trial['timeout']:
                        assert next(simple,None) is None
                    np.testing.assert_array_equal(ear,saved['owner'])
                    np.testing.assert_array_equal(ctrl,ref)
                    trial.update(reads=len(reads),commands_sha256=hashlib.sha256(ctrl.tobytes()).hexdigest())
                commands+=count
                passes+=int(trial['ok'])
                matches+=int(trial['ok']==rows[seed]['ok'])
                (out/f'{seed}.json').write_text(json.dumps(trial,allow_nan=False))
                (out/f'{seed}.npz').write_bytes(trace.read_bytes())
                if (seed-start+1)%25==0 or seed+1==start+n:
                    print(split,seed-start+1,passes,matches,commands,flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('splits',nargs='*',default=['demo','test','stress'])
    a=parser.parse_args()
    execute(a.project,a.out,a.splits)


if __name__=='__main__':
    main()
