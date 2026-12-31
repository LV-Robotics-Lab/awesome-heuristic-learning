"""Recount and join author records. Does not run the policies or recover inputs."""
import hashlib
import json
import os
from collections import Counter
from pathlib import Path

from package_check import unpack

ROOT = Path(os.environ['GERALD'])
HERE = Path(__file__).resolve().parent
TASKS = ('jepa', 'cube', 'pen', 'airpods')
GROUPS = ('clean', 'mild', 'strong')


def packages():
    for line in (HERE / 'records.sha256').read_text().splitlines():
        checksum, name = line.split('  ')
        assert hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == checksum, name
    checks = {}
    for name, length, size in [('camera', 3958, 9220), ('pose', 2545, 6160)]:
        packed = (ROOT / 'push' / (name + '.py')).read_bytes()
        plain = (ROOT / 'push' / (name + '_src.py')).read_bytes()
        raw = unpack(packed, size)
        assert len(packed) == length and raw == plain
        checks[name] = dict(packed_bytes=length, decoded_bytes=size,
                            decoded_equals_plaintext=True, wrapper_executed=False,
                            decoded_sha256=hashlib.sha256(raw).hexdigest())
    return checks


def rows(files, public=False):
    result = {}
    for file in files:
        for line in file.read_text().splitlines():
            r = json.loads(line)
            key = r['task'], r['group'], r['index' if public else 'seed']
            assert key not in result
            assert not r.get('state_mutation', False)
            assert r['success'] is (r['final10'] == 10 and r.get('safe', r.get('vmax', 0) <= 50))
            result[key] = r
    return result


def summarize(data, per_cell):
    keys = set(next(iter(data.values())))
    assert all(records.keys() == keys for records in data.values())
    assert len(keys) == per_cell * len(TASKS) * len(GROUPS)
    cells = {}
    for task in TASKS:
        for group in GROUPS:
            selected = [k for k in keys if k[:2] == (task, group)]
            assert len(selected) == per_cell
            cells[task + '/' + group] = {n: sum(r[k]['success'] for k in selected) for n, r in data.items()}
    return dict(trials=len(keys), passed=dict(sum(map(Counter, cells.values()), Counter())), cells=cells)


def main():
    checked = packages()
    base = ROOT / 'results/push'
    public = {key: rows([base / (key + '-public.jsonl')], True) for key in ['camera', 'pose']}
    for k, row in public['pose'].items():
        assert 0 <= k[2] < 80
        assert all(public['camera'][k][x] == row[x] for x in ('focus', 'start', 'length'))
    new = {key: rows([base / (key + '-new.jsonl')]) for key in ('pose', 'shuai')}
    for key in ('act', 'camera'):
        new[key] = rows(sorted((base / 'same-cases-act-vs-camera' / key).glob('*.jsonl')))
    for key, act in new['act'].items():
        cam = new['camera'][key]
        assert len(bytes.fromhex(act['initial'])) == 32
        for name in ('initial', 'focus', 'source', 'start', 'gain', 'rotation'):
            assert act.get(name) == cam.get(name)
    report = dict(upstream='geraldpeng6/robot-homework@4da5b97aa21bb40cde0b867089b57970fafcbe5c',
                  kind='Author records only', packages=checked, public=summarize(public, 80), additional=summarize(new, 200))
    report['additional'].update(
        distinct_task_seed_pairs=len({(t, s) for t, g, s in new['act']}),
        distinct_act_camera_initial_hashes=len({r['initial'] for r in new['act'].values()}),
        pose_has_initial_hashes=any('initial' in r for r in new['pose'].values()))
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
