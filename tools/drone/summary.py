"""Check the two CSV tables and their separation from browser inputs, using the standard library."""
import base64
import csv
from hashlib import sha256
import json
import math
from pathlib import Path
import statistics
import struct
import zlib

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[1] / 'docs/lab/drone'
LIVE = 'live'
FIXED = 'fixed'
RACE = range(250000, 250100)
PAIRED = range(250000, 250020)
STANDARD = range(701000, 701032)
SEEDS = [*RACE, *STANDARD]


def read_export(file):
    return json.loads((DOCS/file).read_text().split('=', 1)[-1].strip().removesuffix(';'))


def starts():
    metadata = read_export('starts.js')
    assert set(metadata) == {'revision', 'policy', 'bridge', 'model', 'starts'}
    assert metadata['revision'] == '1eee18e784b768a96a762386da5f245502f4fa72'
    assert metadata['policy'] == 'f707ba09624a89601782fecd63a5e48c0b85a3f894b5ac769a106ea921d705f4'
    for digest, name in [('policy','racer.py.txt'), ('bridge','bridge.py')]:
        assert sha256((DOCS/name).read_bytes()).hexdigest() == metadata[digest]
    assert list(map(int, metadata['starts'])) == SEEDS
    assert metadata['model']['order'] == [0,1,2,3,1]
    pairs = {}
    for seed, string in metadata['starts'].items():
        raw = base64.b64decode(string, validate=True)
        vals = struct.unpack('<66f2I', raw)
        assert all(math.isfinite(x) for x in vals)
        assert .03 < vals[47] < .06
        pos = raw[:12] + bytes(12) + raw[12:28]
        layout = raw[28:188]
        pairs[int(seed)] = tuple(sha256(b).hexdigest()[:16] for b in [pos, layout])
    mesh = read_export('mesh.js')
    data = zlib.decompress((DOCS/'cf21B.bin').read_bytes(), wbits=-15)
    assert len(data) == mesh['size'] and sha256(data).hexdigest() == mesh['sha256']
    assert sum(v*12 + t*6 for _, v, t in mesh['parts']) == len(data)
    print(len(pairs), 'reset pairs and', len(mesh['parts']), 'mesh components verified')
    return pairs


def read(name):
    with (HERE/name).open(newline='') as src:
        return list(csv.DictReader(src))


def check():
    source = starts()
    published, extra = read('results.csv'), read('extra.csv')
    assert len(published) == 152 and len(extra) == 112
    rows = published + extra
    index = {}
    for row in rows:
        key = (int(row['seed']), row['method'])
        seed, method = key
        assert key not in index and method in (LIVE,FIXED)
        assert source[seed] == (row['pose'], row['layout'])
        assert row['gate_steps'] == row['chrome_gate_steps']
        assert row['crossings'] == row['chrome_gates'] == row['chrome_inner']
        assert row['steps'] == row['chrome_steps'] and int(row['mask_diffs']) == 0
        times = list(map(int, row['gate_steps'].split()))
        assert len(times) == int(row['crossings']) and times == sorted(set(times))
        assert all(0 < k <= int(row['steps']) for k in times)
        assert (len(times)==5) == (row['finished']=='1') == (row['exit']=='finish')
        if len(times)==5:
            assert times[-1] + 1 == int(row['steps'])
        if method == LIVE or seed in PAIRED:
            assert row in published and row['panel'] == ('race100' if seed in RACE else 'standard')
            assert row['reference_gate_steps'] == row['gate_steps']
            assert row['reference_crossings'] == row['crossings']
            assert row['reference_steps'] == row['steps']
            assert row['pose_match'] == row['layout_match'] == '1'
            assert float(row['max_event_error_m']) < 1e-6
        else:
            assert row in extra and row['panel'] == 'local'
            assert all(not row[k] for k in row if k.startswith('reference_'))
        index[key] = times
    assert set(index) == {(s,m) for s in SEEDS for m in (LIVE,FIXED)}
    for name, seeds, method, expected in [
        ('Published paired', PAIRED, FIXED,3),('Published paired', PAIRED, LIVE,20),
        ('Published race', RACE, LIVE,99), ('Published standard', STANDARD, LIVE,32),
        ('Additional race', RACE[20:], FIXED,14), ('Additional standard', STANDARD, FIXED,8)]:
        laps = [index[s,method][-1]/50 for s in seeds if len(index[s,method])==5]
        print(name, method, f'{len(laps)}/{len(seeds)}', f'mean finish {statistics.mean(laps):.4f} s')
        assert len(laps) == expected
    print('Chrome decisions', sum(int(r['steps']) for r in rows))
    print('Published crossings', sum(int(r['crossings']) for r in published))
    print('Additional crossings', sum(int(r['crossings']) for r in extra))
    for column in [k for k in rows[0] if k.startswith('max_')]:
        values = [float(r[column]) for r in rows if r[column]]
        assert all(math.isfinite(v) and v >= 0 for v in values)
        print(column, max(values))
    assert max(float(r['max_position_m']) for r in rows) < 1e-5
    assert max(float(r['max_aim_m']) for r in rows) < 1e-5


if __name__ == '__main__':
    check()
