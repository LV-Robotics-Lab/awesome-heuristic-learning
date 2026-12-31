"""Cross-check the published compact bundle and per-trial records, offline.

This is an artifact check. It does not claim to run a new MuJoCo rollout.
For new trials, see native.py, pack.py and compare.mjs.
"""
from pathlib import Path
import ast
import csv
import gzip
import hashlib
import json
import math
import struct

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / 'docs/lab'
TASK = LAB / 'rs-golf'
NAMES = {'rs-Lift': (49, 19), 'rs-PickPlaceCan': (118, 23),
         'rs-Stack': (128, 32), 'rs-NutAssemblySquare': (265, 23)}
SEEDS = set(range(300000, 300500))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(path):
    return json.loads(path.read_bytes())


def block(name, header):
    data = gzip.decompress((TASK / (name + '.bin')).read_bytes())
    assert len(data) == header['size'] and sha(data) == header['sha'], name
    n = struct.unpack('<I', data[:4])[0]
    return json.loads(data[4:4+n]), data[4+((n+3) & ~3):]


def check():
    doc = load(HERE / 'checks.json')
    files = load(HERE / 'files.json')
    models = load(HERE / 'models.json')
    profiles = load(HERE / 'profiles.json')
    material = json.loads((TASK / 'fixtures.js').read_text().split('export const fixtures=')[1].strip().removesuffix(';'))
    assert material['rev'] == doc['revision'] == '27be6f38f7f6bae18d95d5cf1020db3eb769c311'
    assert doc['engine'] == sha(gzip.decompress((LAB / 'vendor/mj330/engine.bin').read_bytes()))
    assert doc['first'] == min(SEEDS) and doc['last'] == max(SEEDS)
    assert doc['fullInnerSeeds'] == [300000, 300097, 300499]
    assert sha((TASK / 'trace.py').read_bytes()) == material['bridge']
    assert sha((TASK / 'LICENSE').read_bytes()) == files['LICENSE']
    assert set(material['models']) == set(material['programs']) == set(doc['tasks']) == set(profiles) == set(NAMES)
    visual, data = block('arm', material['visual'])
    for key, field in [('n', 'vertices'), ('f', 'triangles')]:
        assert sum(m[key] for m in visual.values()) == models['visual'][field]
    assert len(data) == 6 * (models['visual']['vertices'] + models['visual']['triangles'])
    geometry, data = block('meshes', material['physics'])
    assert {sha(data[i:i+n]) for i, n in geometry.values()} == set(models['meshSources'].values())
    result = (HERE / 'results.csv').read_bytes()
    assert sha(result) == doc['results']
    records = list(csv.DictReader(result.decode().splitlines()))
    assert len(records) == 2000
    previous = {(r['task'], int(r['seed'])): r for r in
                csv.DictReader((HERE.parent / 'policy-golf/results.csv').read_text().splitlines())
                if r['task'] in NAMES}
    for name, (size, no) in NAMES.items():
        raw = (TASK / (name + '.py.txt')).read_bytes()
        policy = material['programs'][name]
        assert len(raw) == size == policy['bytes']
        assert sha(raw) == policy['sha'] == files[policy['path']]
        meta, values = block(name, material['models'][name])
        assert set(meta) == {'nq','nv','ng','nb','no','base','extra','defaults','columns','count',
                             'ngeom','bodies','display','xml'}
        assert meta['no'] == no and meta['count'] == 500
        assert len(meta['defaults']) == meta['nq'] + meta['nv'] + 7 * len(meta['extra']) + 3 * (name == 'rs-Lift')
        assert len(values) == 8 * len(meta['columns']) * 500
        assert all(math.isfinite(x) for x, in struct.iter_unpack('<d', values))
        assert meta['ng'] == models[name]['original'] == meta['ngeom'] + 54
        assert meta['ngeom'] == models[name]['retained'] and models[name]['fields'] == 41
        assert set(s['mesh'] for s in meta['display'] if 'mesh' in s).issubset(visual)
        assert sorted(s['pad'] for s in meta['display'] if 'pad' in s) == [0, 1]
        src = raw.decode('ascii')
        parts = {ast.get_source_segment(src, e) for e in ast.walk(ast.parse(src)) if isinstance(e, ast.expr)}
        profile = profiles[name]
        assert profile['source'].endswith(doc['revision'] + '/' + policy['path'])
        assert set(profile['ast'].values()).issubset(parts)
        ops = profile['ops']
        assert [o['line'] for o in ops] == list(range(len(ops)))
        reads = [interval for op in ops for interval in op.get('reads', [])]
        expected = []
        for expr in ast.walk(ast.parse(src)):
            if isinstance(expr, ast.Subscript) and isinstance(expr.value, ast.Name) and expr.value.id == 'o':
                k = expr.slice
                if isinstance(k, ast.Slice):
                    expected.append([k.lower.value if k.lower else 0,k.upper.value])
                else:
                    expected.append([k.value,k.value+1])
        assert sorted(reads) == sorted(expected)
        for op in ops:
            assert (op['owner'] == 'tick › play') == (op['key'] in profile['ast'])
        for call in ['mj_step1','mj_step2','run_controller','mj_jacSite','nullspace_torques']:
            assert sum(n for op in ops for p, n in op.get('groups', {}).items() if p.endswith(' › ' + call)) == 25
        rows = [{k:float(v) for k,v in r.items() if k!='task'} for r in records if r['task']==name]
        t = doc['tasks'][name]
        assert len(rows) == t['count'] == 500 and {r['seed'] for r in rows} == SEEDS
        prior_changed = []
        for row in rows:
            seed = int(row['seed'])
            assert all(map(math.isfinite,row.values()))
            assert row['native_ok'] in {0,1} and row['chrome_ok'] in {0,1}
            assert row['author_ok'] == int(previous[name,seed]['published'])
            assert row['native_ok'] == int(previous[name,seed]['native'])
            if row['native_steps'] != int(previous[name,seed]['steps']):
                prior_changed.append(seed)
            assert row['operations'] == row['chrome_steps'] * len(ops)
            assert row['shared'] == min(row['native_steps'],row['chrome_steps'])
            assert row['inner_steps'] == (25 * row['native_steps'] if seed in doc['fullInnerSeeds'] else 0)
            for env in ('native','chrome'):
                assert 1 <= row[env+'_steps'] <= 500
                if row[env+'_ok'] == 0:
                    assert row[env+'_steps'] == 500
        assert len(prior_changed) == t['previousDifferentStop']
        assert t['authorNative'] == [int(r['seed']) for r in rows if r['native_ok'] != r['author_ok']]
        assert t['previousNative'] == []
        assert t['meanNative'] == t['nativeDecisions'] / 500
        assert t['meanChrome'] == t['chromeDecisions'] / 500
        assert t['firstGoalDifferent'] == sum(r['native_first_goal'] != r['first_goal'] for r in rows)
        assert t['firstReleaseDifferent'] == sum(r['native_first_release'] != r['first_release'] for r in rows)
        assert t['anyGoalDifferent'] == sum(r['first_goal_diff'] > 0 for r in rows)
        assert t['anyReleaseDifferent'] == sum(r['first_release_diff'] > 0 for r in rows)
        assert t['oneMmDifference'] == sum(r['first_mm'] > 0 for r in rows)
        assert t['oneMmDifference'] == sum(r['max_xyz'] >= .001 for r in rows)
        assert t['commonDecisions'] == sum(r['shared'] for r in rows)
        assert t['actionDifferent'] == sum(r['diff_action'] for r in rows)
        pairs = {'native_ok':'native', 'chrome_ok':'chrome', 'author_ok':'published',
                 'native_steps':'nativeDecisions', 'chrome_steps':'chromeDecisions', 'operations':'operations',
                 'inner_steps':'innerSteps', 'inner_grade_diff':'innerGradeDifferent',
                 'same_raw_neq':'fixedDifferent', 'same_clip_neq':'fixedClippedDifferent',
                 'quat_flip':'quaternionSignChanges', 'fallbacks':'linearSolveFallbacks'}
        for k, attribute in pairs.items():
            assert sum(r[k] for r in rows) == t[attribute], (name,k)
        for k, bound in t['maxima'].items():
            high = max(rows,key=lambda x:x[k])
            assert high[k] == bound['value'] and (not high[k] or high['seed']==bound['seed'])
        mismatch = [int(r['seed']) for r in rows if r['native_ok'] != r['chrome_ok']]
        assert mismatch == t['nativeChrome']
        expected_examples = {300000, 300097, 300098, 300099} if name == 'rs-NutAssemblySquare' else set()
        assert set(map(int,t['examples'])) == expected_examples.union(mismatch)
        for key, sample in t['examples'].items():
            rec = next(r for r in rows if r['seed'] == int(key))
            assert rec['chrome_ok'] == sample['judge']['success']
            if 'height' in sample['judge']:
                assert sample['chromeFinal'][2] == sample['judge']['height']
            assert sample['chromePeakInputZ'] >= sample['chromeLastInput'][2]
            assert sample['nativePeakInputZ'] >= sample['nativeLastInput'][2]
            if name == 'rs-NutAssemblySquare':
                assert (sample['chromePeakInputZ'] > .97) == (rec['first_goal'] > 0)
                assert (sample['nativePeakInputZ'] > .97) == (rec['native_first_goal'] > 0)
        assert t['differentStop'] == sum(r['native_steps'] != r['chrome_steps'] for r in rows)
        print(name,'submitted',t['bytes'],'B · native',t['native'],'· Chrome',t['chrome'],
              '· same stop',500-t['differentStop'],'· different verdict',mismatch)

    components = load(HERE / 'components.json')
    assert components['chrome'] == doc['chrome']
    assert components['axes'] == ['x', 'y', 'z', 'rx', 'ry', 'rz', 'gripper']
    assert set(components['tasks']) == set(NAMES)
    for name, x in components['tasks'].items():
        t = doc['tasks'][name]
        assert x['digest'] == files['tasks/' + name + '.py'] and x['decisions'] == t['nativeDecisions']
        for k, count in [('raw', 'fixedDifferent'), ('clip', 'fixedClippedDifferent')]:
            values = x[k]
            assert values['changed'] == t[count]
            assert max(values['max']) == t['maxima']['same_'+k]['value']
            assert all(len(values[f]) == 7 for f in ('sign','max','components'))
            assert max(values['components']) <= values['changed'] <= sum(values['components'])
            for n, delta, sign in zip(values['components'], values['max'], values['sign']):
                assert (n > 0) == (delta > 0)
                assert 0 <= sign <= n <= x['decisions']
            assert not any(values['sign'])
            assert not any(values['components'][i] for i in (0,1,2,5,6))
            if name != 'rs-NutAssemblySquare':
                assert not any(values['components'])

    compat = load(HERE / 'compatibility.json')
    assert compat['current'] == doc['engine'] and compat['startsPerProgram']==500
    assert len(compat['programs']) == 16
    for key, digest in compat['priorReports'].items():
        assert sha((HERE.parent/key).read_bytes()) == digest
    for program, probes in compat['programs'].items():
        assert sorted(map(int,probes))==compat['sampled']
        assert all(len(p['sha'])==64 and 0<p['decisions']<=500 for p in probes.values()), program
    print('Verified bundle hashes, source spans, component differences, call counts, 2,000 rows and compatibility report.')


if __name__ == '__main__':
    check()
