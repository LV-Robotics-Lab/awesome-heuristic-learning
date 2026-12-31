"""Compare each shared Kori input with the pinned 11M-ACT test archives."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import numpy as np

ACT = Path(os.environ['ACT_ROOT'])
ROOT = Path(__file__).resolve().parents[2]
KORI = Path(os.environ.get('KORI_FIXTURES', ROOT / 'docs/lab/kori'))
manifest = json.loads((KORI / 'fixtures.js').read_text().split('export const fixtures=')[1].rstrip(';\n'))
cases = json.loads((ACT / 'test/cases.json').read_text())
path = Path(os.environ['GERALD']) / 'results/push/pose-public.jsonl'
source = {(r['task'], r['group'], r['index']): r for r in map(json.loads, path.read_text().splitlines())}
assert len(source) == 960


def digest(data):
    return hashlib.sha256(data).hexdigest()


meshes = gzip.decompress((KORI / 'lod.bin').read_bytes())
size, checksum, files = manifest['meshes']
assert len(meshes) == size and digest(meshes) == checksum
assert b''.join((ACT / 'sim/lod' / name).read_bytes() for name in files) == meshes
total = 0
tasks = {}
with np.load(ACT / 'test/initial.npz') as initial, np.load(ACT / 'test/forces.npz') as forces:
    assert len(forces.files) == 640
    for task, info in manifest['tasks'].items():
        assert digest((ACT / 'sim' / (task+'.xml')).read_bytes()) == info['xml']
        assert info['horizon'] == cases['horizon'][task]
        data = gzip.decompress((KORI / (task+'-external.bin')).read_bytes())
        assert [len(data), digest(data)] == info['external']
        offset = 4 + int.from_bytes(data[:4], 'little')
        rows = json.loads(data[4:offset])
        assert len(rows) == 80
        assert np.array_equal([r['state'] for r in rows], initial[task+'_initial_state'])
        assert np.array_equal([r['target'] for r in rows], initial[task+'_goal'][:, :, :3])
        position = 0
        for i, row in enumerate(rows):
            assert set(row) == {'fixed', 'state', 'target', 'mild', 'strong'}
            anchor = {'pen': 'cup', 'airpods': 'case'}.get(task)
            if anchor:
                assert row['fixed'] == [anchor, initial[task+'_objects'][i, 1, :3].tolist()]
            else:
                assert row['fixed'] is None
            for group in ('clean', 'mild', 'strong'):
                schedule = cases['cases'][task][group][i]
                assert schedule['index'] == 720+i
                assert all(schedule[k] == source[task, group, i][k] for k in ('focus', 'start', 'length'))
                if group == 'clean':
                    assert schedule['start'] == -1 and schedule['length'] == 0
                    continue
                focus, times, addr = row[group]
                assert focus == schedule['focus'] and addr == position
                start = schedule['start']
                assert times == list(range(start, start+schedule['length']))
                original = forces[f'{task}_{group}_{i}']
                assert original.shape == (len(times), 20, 7)
                expected = np.asarray(original, dtype='<f8').tobytes()
                assert data[offset+addr:offset+addr+len(expected)] == expected
                position += len(expected)
        assert len(data) == offset + position
        tasks[task] = dict(starts=80, trials=240, wrench_samples=position//56,
                           inputs_sha256=digest(data), xml_sha256=info['xml'])
        total += position//56
print(json.dumps(dict(tasks=tasks, source_indices=[0, 79], dataset_ids=[720, 799],
                      trials=len(source), wrench_samples=total, mesh_sha256=checksum),
                 indent=2, sort_keys=True))
