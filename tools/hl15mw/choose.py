"""Plan follow-up diagnostics after scoring, keeping the first and all outcome changes."""
from pathlib import Path
import argparse
import csv


def rows(path):
    with path.open() as f:
        return list(csv.DictReader(f))


def collect(folder, cases):
    suite = rows(folder / 'suite.csv')
    paired = rows(folder / 'paired.csv')
    assert len(suite) == 5000 and len(paired) == 1000
    def put(task, group, trial):
        cases[(task, group, int(trial))] = None

    # In each direction compare the earliest timing difference on a
    # shared success, preserving the original published order of starts.
    for sign in (1, -1):
        for r in suite:
            if r['live_first'] and r['published_first']:
                delta = int(r['live_first']) - int(r['published_first'])
                if sign * delta > 0:
                    put(r['task'], 'quality', r['trial'])
                    break
    for r in suite:
        if r['published_final'] != r['live_final'] or r['published_any'] != r['live_any']:
            put(r['task'], 'quality', r['trial'])
        if r['task'] == 'StickPull' and r['published_final'] == '0':
            put('StickPull', 'quality', r['trial'])
        if r['trial'] == '1' and r['task'] == 'Basketball':
            put('Basketball', 'quality', 1)
    for r in paired:
        if (r['trial'] == '1' or r['published_final'] != r['live_final'] or
                r['published_any'] != r['live_any'] or r['published_proxy'] != r['live_proxy']):
            for group in ['paired', 'timed']:
                put('Basketball', group, r['trial'])


def select(folder, output):
    cases = {}
    collect(folder / 'vertex', cases)
    collect(folder, cases)
    with output.open('w') as dest:
        w = csv.writer(dest, lineterminator='\n')
        w.writerow(('task', 'group', 'trial'))
        w.writerows(cases)
    print(len(cases), 'diagnostic cases')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parent / 'selected.csv')
    args = parser.parse_args()
    select(args.source, args.out)
