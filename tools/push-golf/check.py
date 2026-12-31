"""Check the released files and reconcile per-seed rows with the summaries.

This uses only Python's standard library. It neither executes controllers nor
replaces the independent runs documented in README.md.
"""
import argparse
import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1] / 'docs/lab'
PIN = '27be6f38f7f6bae18d95d5cf1020db3eb769c311'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    if not __debug__:
        raise ValueError("Run without -O")
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("folder", nargs="?", type=Path, default=HERE, help="Completed full comparison")
    folder = p.parse_args().folder
    local = SITE/'push-golf'
    manifest = local/'release.json'
    assert digest(manifest) == '6a99b3dac2294688159299e40040dba93ce0645bb7eac2a9cdc1c5df84830d1a'
    release = json.loads(manifest.read_bytes())
    assert release['pin'] == PIN
    for name, (size, sha) in release["files"].items():
        if name.startswith("results/"):
            continue
        filename = name.removeprefix("tasks/").replace("/", "-") + (".txt" if name.endswith(".py") else "")
        path = local/filename
        assert path.stat().st_size == size and digest(path) == sha, filename

    def report(name):
        return json.loads((folder/(name+'.json')).read_text())
    summary, fixed, env, trials = map(report, ('summary', 'same-input', 'environment', 'trials'))
    assert all(data['pin'] == PIN for data in (summary, fixed, env, trials))
    assert summary['chrome'] == fixed['chrome'] == trials['chrome']
    assert not summary['native']['sample']
    raster, invalid = report('raster'), report('invalid')
    assert raster['before']['sha'] == digest(SITE/'pixel/world.wasm')
    assert raster['after']['sha'] == digest(local/'world.wasm') == env['engine']
    assert not raster['after']['rgb'] and not raster['after']['mask']
    sets = defaultdict(list)
    with (folder/'results.csv').open(newline='') as fp:
        for row in csv.DictReader(fp):
            sets[row['bytes'] + '-' + row['split']].append(row)
    keys = {f'{n}-{lo}' for n in (257, 283, 360) for lo in (100000, 300000)}
    assert set(sets) == keys
    assert all(set(data['groups']) == keys for data in (summary, fixed, env))
    failures = []
    for key, rows in sets.items():
        n, lo = map(int, key.split('-'))
        g, equal, forced = (m['groups'][key] for m in (summary, fixed, env))
        assert [int(r['seed']) for r in rows] == list(range(lo, lo+500))
        assert g['episodes'] == equal['episodes'] == forced['episodes'] == 500
        assert g['published'] == summary['native']['published'].get(key)
        for r in rows:
            seed = int(r['seed'])
            expected = g['published']
            label = '' if expected is None else str(seed not in expected['failed']).lower()
            assert r['published'] == label
            for side in ('native', 'chrome'):
                passed = r[side] == 'true'
                steps = int(r[side+'Steps'])
                first = int(r[side+'First'])
                assert passed == (float(r[side+'Final']) > .95)
                assert 0 <= first <= steps <= 300
                if n == 283:
                    assert steps == 300 and (first > 0 or not passed)
                else:
                    assert first == (steps if passed else 0)
                    if not first and steps < 300:
                        assert side == 'chrome' and int(r['invalidAt']) == steps+1
            issued = int(r['chromeSteps'])
            assert int(r['ticks']) == issued*10
            assert int(r['visits']) == 1 + (12 if n == 283 else 11)*issued + (10 if r['invalidAt'] else 0)
            if r['invalidAt']:
                failures.append((key, seed, int(r['invalidAt'])))
        for side in ('native', 'chrome'):
            failed = [int(r['seed']) for r in rows if r[side] == 'false']
            assert failed == g[side+'Failed'] and g[side] == len(rows)-len(failed)
            assert sum(int(r[side+'First']) > 0 for r in rows) == g[side+'Ever']
            assert sum(int(r[side+'Steps']) for r in rows) == g[side+'Steps']
        assert [int(r['seed']) for r in rows if r['chrome'] != r['native']] == g['verdictMismatch']
        assert sum(r['actionDiff'] == '-1' for r in rows) == g['allCommandMatches']
        if n == 360:
            assert sum(r['rgbDiff'] == '-1' for r in rows) == g['allRGBMatches']
            assert raster['groups'][str(lo)]['frames'] == forced['images'] == g['nativeSteps']+500
        assert sum(int(r['visits']) for r in rows) == sum(g['checks'].values()) == g['operations']
        assert equal['commands'] == forced['steps'] == g['nativeSteps']
        assert equal['unequal'] == len(equal['differences'])
        print(key, 'published', (g['published'] or {}).get('success'), 'native', g['native'],
              'Chrome', g['chrome'], 'different verdicts', g['verdictMismatch'])
    assert failures == [(f['group'], f['seed'], f['attempted']) for f in invalid]
    assert all(not f['nativeValid'] for f in invalid)
    assert len(trials['cases']) == 11 and all(t['independent'] for t in trials['cases'])
    print(sum(map(len, sets.values())), "rows checked,", raster['frames'], "camera tests")


if __name__ == "__main__":
    main()
