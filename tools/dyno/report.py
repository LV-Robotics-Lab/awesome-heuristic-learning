"""Check the original, native and Chrome results, retaining every seed."""
import argparse
import collections
import csv
import json
from pathlib import Path

PLAYERS = ('sonnet', 'opus', 'fable', 'haiku')


def records(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def keyed(path):
    values = records(path)
    rows = {(r['player'], r['seed']): r for r in values}
    assert len(rows) == len(values) == 80
    return rows


def main():
    parser = argparse.ArgumentParser()
    for field in ['race', 'native', 'browser', 'gallery', 'output']:
        parser.add_argument(field, type=Path)
    args = parser.parse_args()
    native, browser, gallery = map(keyed, [args.native, args.browser, args.gallery])
    data = []
    for name in PLAYERS:
        rows = records(args.race / 'scores' / (name + '.jsonl'))
        summary = rows.pop()
        assert summary['runs'] == 20 and summary['upright'] == sum(r['end']=='time' for r in rows)
        expected = {r['seed']: r for r in rows}
        assert len(rows) == len(expected) == 20
        for seed in range(100, 120):
            n, b, g = (d[name, seed] for d in (native, browser, gallery))
            assert all(n[k] == v for k, v in expected[seed].items()), (name, seed)
            assert n['program'] == 'running'
            assert all(g[k] == b[k] for k in g), (name, seed, 'gallery differs')
            assert n['steps'] == b['nativeSteps'] == b['steps']
            assert n['end'] == b['end'] and n['at_end_of_joint'] == b['at_end_of_joint']
            for k in ['metres', 'sideways', 'seconds']:
                assert n[k] == round(b[k], 3), (name, seed, k)
            assert n['fastest'] == round(b['fastest'], 3)
            assert b['sharedSpeed'] < 1e-8 and b['sharedAim'] < 1e-10
            assert b['peakRoot'] < 1e-6 and b['peakJoint'] < 1e-6
            assert b['peakCtrl'] < 1e-6 and b['peakVel'] < 1e-5 and b['peakSpeed'] < 1e-5
            assert not b['firstMM']
            data.append(dict(player=name, seed=seed, published_m=n['metres'],
                native_m=b['nativeX'], browser_m=b['metres'], native_y_m=b['nativeY'],
                browser_y_m=b['sideways'], end=b['end'], seconds=n['seconds'], steps=b['steps'],
                at_end_of_joint=n['at_end_of_joint'], native_fastest=n['fastest'],
                browser_fastest=b['fastest'], same_input_speed=b['sharedSpeed'],
                same_input_aim=b['sharedAim'], max_pelvis_m=b['peakRoot'], max_joint_rad=b['peakJoint'],
                max_qvel=b['peakVel'], max_ctrl_rad=b['peakCtrl'], max_speed=b['peakSpeed'],
                waits=b['waits'], probes=b['probes'], distinct=b['distinct'], chrome=b['chrome']))
        own = data[-20:]
        print(name, collections.Counter(r['end'] for r in own), sum(r['browser_m'] for r in own) / 20)
    print('steps', sum(r['steps'] for r in data), 'waits', sum(r['waits'] for r in data))
    for k in ['same_input_speed', 'same_input_aim', 'max_pelvis_m', 'max_joint_rad',
              'max_qvel', 'max_ctrl_rad', 'max_speed']:
        print(k, max(r[k] for r in data))
    with args.output.open('w', newline='') as stream:
        out = csv.DictWriter(stream, fieldnames=list(data[0]), lineterminator='\n')
        out.writeheader()
        out.writerows(data)


if __name__ == '__main__':
    main()
