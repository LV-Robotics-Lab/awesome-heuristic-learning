"""Summarize the two non-random diagnostic sets and check coverage against the release."""
import argparse
import csv
import json
from pathlib import Path
import sys

from native import author_rows


def main():
    p = argparse.ArgumentParser()
    p.add_argument('release', type=Path)
    p.add_argument('primary', type=Path)
    p.add_argument('misses', type=Path)
    args = p.parse_args()
    released = author_rows(args.release / 'results/code_800.csv')
    w = csv.writer(sys.stdout, lineterminator='\n')
    fields = ['strict', 'precise', 'valid', 'renew']
    names = ['browser', 'native', 'release']
    w.writerow(['set', 'seed', 'mode'] + [name + '_' + k for name in names for k in fields] +
               ['matching_commands_of_800', 'max_target_difference_same_input', 'same_trigger_times',
                'trigger_steps_browser', 'trigger_steps_native'])
    hits, branches = set(), set()
    for label, filename in [('primary', args.primary), ('misses', args.misses)]:
        data = json.loads(filename.read_text())
        assert data['totals']['trials'] == len(data['trials']) == (20 if label == 'primary' else 12)
        for d in data['trials']:
            key = d['seed'], d['mode']
            assert key not in hits and d['release'] == released[key]
            hits.add(key)
            if label == 'primary':
                assert key[0] in (3640001, 3640007)
            else:
                assert not released[key]['precise']
            assert d['policiesIdentical']
            branches.update(d['observedBranches'])
            frames = [' '.join(str(a[0]) for a in d[name + 'Events']) for name in names[:2]]
            w.writerow([label, *key] + [d[name][k] for name in names for k in fields] +
                       [d['sameCommands'], d['sameInputMaxDelta'], int(d['sameTriggerTimes']), *frames])
    assert len(branches) == 12
    assert {key for key, r in released.items() if not r['precise']} <= hits


if __name__ == '__main__':
    main()
