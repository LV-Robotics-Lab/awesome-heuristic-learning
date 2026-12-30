"""Check the published records, then optionally run the verified Python releases.

The trial uses a temporary scene link and never writes to either checkout.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import tempfile
import types
import os
import sys

FILES = {
    'arena.py': '8b68609860c578137115165f59d2744263d046396c33cacce5474e3f4f036cce',
    'heldout/manifest.json': 'ea7cf98da3cdcc5cbdd5da4088bf45ac539e7274ba29c89e658d0abca956dcdd',
    'heldout/seed.jsonl': '89cb3229c49e8a32ccd84aed0da31dff6d70acaa9053b164c2b17096c0d7766e',
    'heldout/final.jsonl': '6e1511f5a352bc42cdc8845f047c943ea2b3a35d94ca17f93d6542e32213db0a',
    'seed.py': '4997454dcd717783b85370a2f399d76c5e6bc543a020f863460d2a7dbd4612b1',
    'round1/winner.py': '058a49224e768909a8d18188c23ae74365da2b699c20ff16c199e382e343b9f2',
    'heldout/policy.py': 'c9a5e9f574d2e28f282012ba5824153257cf784be04782c5ba9ff224e469e530',
}
POLICY = {'seed':'seed.py', 'w':'round1/winner.py', 'final':'heldout/policy.py'}
TASKS = ['jepa', 'push', 'pen', 'cube', 'airpods']


def verify(path, expected):
    buf = path.read_bytes()
    if hashlib.sha256(buf).hexdigest() != expected:
        raise ValueError('SHA-256 mismatch in ' + str(path))
    return buf


def records(origin, sim):
    raw = {path: verify(origin/path, sha) for path, sha in FILES.items()}
    manifest = json.loads(raw['heldout/manifest.json'])
    for path, sha in manifest['files'].items():
        if path.startswith('scene/'):
            verify(sim/path[6:], sha)
    seeds = manifest['seeds']
    assert all(len(v) == 1000 for v in seeds.values()) and seeds['push'] == seeds['jepa']
    assert len(set(sum(seeds.values(), []))) == 4000
    banks = {}
    for version, n in [('seed',100), ('final',1000)]:
        rows = [json.loads(line) for line in raw['heldout/'+version+'.jsonl'].splitlines()]
        bank = {(r['task'],r['seed']): r for r in rows}
        assert len(rows) == len(bank) == 5*n
        assert set(bank) == {(task,seed) for task in TASKS for seed in seeds[task][:n]}
        by_task = Counter(t for (t,_), r in bank.items() if r['passed'])
        print(version, [by_task[t] for t in TASKS], sum(by_task.values()), '/', len(rows))
        banks[version] = bank
    paired = Counter()
    for key,a in banks['seed'].items():
        b = banks['final'][key]
        assert all(a[k] == b[k] for k in ['gains','raw_start','fixed','push','at','force'])
        assert (a['seed']%5 == 0) == (a['gains']==[1,1,1])
        assert b['passed']
        paired[a['seed']%5 == 0,a['passed']] += 1
    assert paired == {(True,True):100, (False,True):187, (False,False):213}
    assert all(r['passed'] for r in banks['final'].values())
    return raw, seeds, banks


def run(origin, sim, args):
    raw, seeds, banks = records(origin, sim)
    if args.records:
        return
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root/'scene').symlink_to(sim, target_is_directory=True)
        wd = Path.cwd()
        os.chdir(root)
        try:
            arena = types.ModuleType('arena')
            arena.__file__ = str(root/'arena.py')
            exec(compile(raw['arena.py'],arena.__file__,'exec'), vars(arena))
            assert arena.mj.__version__ == '3.3.7' and arena.np.__version__ == '1.26.4'
            path = POLICY[args.revision]
            (root/'policy.py').write_bytes(raw[path])
            assert arena.activate(root/'policy.py') == FILES[path]
            if args.unit:
                arena.gains = lambda _: arena.np.ones(3)
            task = args.task
            seed = seeds[task][args.layout-1]
            out = args.out
            photos = None
            if out:
                out.mkdir(parents=True, exist_ok=False)
                def photos(at, camera, rgb):
                    arena.np.save(out / f'{at:04d}-{camera}.npy', rgb)
                steps = []
                original = arena.step
                def wrapper(m, d, command, pulse=None):
                    steps.append(command.copy())
                    original(m,d,command,pulse)
                arena.step = wrapper
            try:
                row = arena.trial(task, seed, photos=photos)
                if out:
                    arena.np.save(out/'targets.npy', arena.np.array(steps))
                    (out/'result.json').write_text(json.dumps(row))
                print(json.dumps({k:row[k] for k in ['task','seed','steps','passed','gains','push',
                    'at','jump_mm','shots','peak','error','last10']}))
                expected = banks.get(args.revision, {}).get((task, seed))
                if expected is not None and not args.unit:
                    assert all(row[k]==expected[k] for k in ['task','seed','push','at'])
                    for key in ['gains','force','fixed']:
                        arena.np.testing.assert_allclose(row[key], expected[key], atol=1e-14, rtol=0)
                    print('Published comparison', {k:expected[k] for k in ['passed','steps','jump_mm','shots']})
                    print('Max settled start difference', max(abs(x-y) for x,y in zip(row['raw_start'],expected['raw_start'])))
            finally:
                arena.environment('jepa' if task=='push' else task)[1].close()
        finally:
            os.chdir(wd)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('project', type=Path)
    cli.add_argument('act', type=Path)
    cli.add_argument('--records', action='store_true')
    cli.add_argument('--unit', action='store_true', help='Use gain 1 on every channel')
    cli.add_argument('--out', type=Path, help='New directory for private native observations and actions')
    cli.add_argument('--task', choices=TASKS, default='push')
    cli.add_argument('--layout', type=int, default=2)
    cli.add_argument('--revision', choices=POLICY, default='final')
    args = cli.parse_args()
    if not 1 <= args.layout <= 1000:
        cli.error('Layout must be between 1 and 1000')
    if args.out:
        args.out = args.out.resolve()
    run(args.project.resolve(), args.act.resolve()/'sim', args)
