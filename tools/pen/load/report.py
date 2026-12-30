"""Join independent MuJoCo and Chrome results without giving the browser labels."""
import argparse
import csv
from hashlib import sha256
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
MASSES = [17.5, 35, 70]
MODES = ['slow', 'smooth', 'record', 'sensor']
starts = [(s, g) for s in range(23660000, 23660064) for g in MASSES]


def read(f, key):
    with f.open() as fp:
        rows = list(csv.DictReader(fp))
    by = {key(r): r for r in rows}
    if len(by) != len(rows):
        raise ValueError(f'Duplicate key in {f}')
    return by


def pair(r):
    return int(r['seed']), float(r['grams'])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder', type=Path, help='native.csv, chrome.csv, sensor.csv')
    p.add_argument('measurements', type=Path)
    p.add_argument('--out', type=Path, default=HERE)
    args = p.parse_args()
    src = args.folder
    assert sha256(args.measurements.read_bytes()).hexdigest() == '13322a812abd3f6b17a4ea1a6dc44b13375bb2838af6c4fd2e51585fef5dc189'
    def policy(r):
        return *pair(r), int(r['blend'])
    upstream = read(args.measurements, policy)
    native = read(src/'native.csv', policy)
    live = read(src/'sensor.csv', pair)
    web = read(src/'chrome.csv', lambda r: (*pair(r), r['mode']))
    assert set(native) == set(upstream) == {(*pair, i) for pair in starts for i in (0, 1)}
    assert set(live) == set(starts)
    assert set(web) == {(*pair, mode) for pair in starts for mode in MODES}
    for r in native.values():
        for k in ['touch', 'ground', 'passed']:
            assert r[k] == r['published_'+k]
        assert math.isclose(float(r['turns']), float(r['published_turns']), abs_tol=1e-12)
    matches = ['commands', 'touch', 'ground', 'passed']
    report = {'release_digests_equal_of_64': sum(native[s, 35, 0]['eye'] == native[s, 35, 0]['published_eye']
                                                  for s, g in starts if g == 35)}
    records = []
    for index, mode in enumerate(MODES):
        totals = dict.fromkeys(matches, 0)
        success = [[0, 0] for _ in MASSES]
        turn_diff, median_diff = 0, 0
        disagree = []
        for seed, g in starts:
            r = web[seed, g, mode]
            reference = upstream[seed, g, 0] if mode == 'record' else live[seed, g]
            if index < 2:
                expected = index
                median = ''
                assert not r['median']
            else:
                median = float(reference['median'])
                delta = abs(median - float(r['median']))
                assert math.isfinite(delta)
                median_diff = max(median_diff, delta)
                expected = int(median < .00250)
                assert int(r['blend']) == int(float(r['median']) < .00250)
            if int(r['blend']) != expected:
                disagree.append([seed, g])
            actual = int(r['blend'])
            baseline = native[seed, g, expected]
            assert r['commands_sha256'] == native[seed, g, actual]['commands_sha256']
            totals['commands'] += baseline['commands_sha256'] == r['commands_sha256']
            for k in matches[1:]:
                totals[k] += baseline[k] == r[k]
            d = abs(float(baseline['turns']) - float(r['turns']))
            assert math.isfinite(d)
            turn_diff = max(turn_diff, d)
            success[MASSES.index(g)][0] += int(baseline['passed'])
            success[MASSES.index(g)][1] += int(r['passed'])
            records.append([seed, g, mode, median, r['median'], expected, actual, r['commands_sha256'],
                            baseline['touch'], r['touch'], baseline['ground'], r['ground'],
                            baseline['turns'], r['turns'], baseline['passed'], r['passed'], r['fma']])
        report[mode] = dict(agree_of_192=totals, max_delta_turns=turn_diff, max_delta_radians=median_diff,
                            different_branches=disagree, passes_native_browser=success)
    assert [x[0] for x in report['record']['passes_native_browser']] == [53, 59, 56]
    args.out.mkdir(parents=True, exist_ok=True)
    with (args.out/'results.csv').open('w') as f:
        out = csv.writer(f, lineterminator='\n')
        out.writerow('seed grams mode median_native median_browser blend_native blend_browser browser_commands_sha256 '
                     'touch_native touch_browser ground_native ground_browser turns_native turns_browser '
                     'passed_native passed_browser fused'.split())
        out.writerows(records)
    text = json.dumps(report, indent=2, allow_nan=False)
    (args.out/'checks.json').write_text(text+'\n')
    for mode in MODES:
        print(mode, report[mode])


if __name__ == '__main__':
    main()
