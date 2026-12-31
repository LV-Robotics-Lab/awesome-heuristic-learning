"""Compare the two complete browser evaluations and their identifiers."""
from pathlib import Path
from collections import defaultdict
import argparse
import csv


def read(path, default=None):
    out = {}
    with path.open() as stream:
        for row in csv.DictReader(stream):
            key = (row.get('task', 'Basketball'), row.get('group', default), int(row['trial']), int(row['seed']))
            assert key not in out
            out[key] = row
    return out


def compare(folder):
    def cohort(parent):
        suite = read(parent / 'suite.csv', 'quality')
        paired = read(parent / 'paired.csv')
        assert len(suite) == 5000 and len(paired) == 1000
        return {**suite, **paired}
    after = cohort(folder)
    before = cohort(folder / 'vertex')
    assert before.keys() == after.keys()
    groups = defaultdict(list)
    mismatches = []
    for key, row in after.items():
        old = before[key]
        for k in ('published_first','published_final','published_any'):
            assert old[k] == row[k]
        task, group, trial, seed = key
        groups[task,group].append((old,row))
        if any(old[k] != row[k] or old[k] != row[k.replace('live','published')]
               for k in ('live_any','live_final')):
            mismatches.append(dict(task=task,group=group,trial=trial,seed=seed,
                **{who+'_'+m: (old if who == 'vertex' else row)[('published_' if who=='published' else 'live_')+m]
                   for m in ('first','any','final') for who in ('published','vertex','classic')}))
    rows = []
    for key, pairs in groups.items():
        data = dict(task=key[0], group=key[1], n=len(pairs))
        for measure in ('any','final','first'):
            ref, value = 'published_' + measure, 'live_' + measure
            data.update({
                measure + '_vertex_mismatches': sum(a[value] != a[ref] for a,b in pairs),
                measure + '_classic_mismatches': sum(b[value] != b[ref] for a,b in pairs),
                measure + '_corrected': sum(a[value] != a[ref] and b[value] == b[ref] for a,b in pairs),
                measure + '_new_diff': sum(a[value] == a[ref] and b[value] != b[ref] for a,b in pairs)})
        data.update(vertex_action_identical=sum(int(a['same_action_bytes']) for a,b in pairs),
                    classic_action_identical=sum(int(b['same_action_bytes']) for a,b in pairs))
        rows.append(data)
    for name, data in [('normal-change.csv', rows), ('different.csv', mismatches)]:
        with (folder / name).open('w') as dest:
            w = csv.DictWriter(dest, fieldnames=list(data[0]), lineterminator='\n')
            w.writeheader()
            w.writerows(data)
    for group in ('quality','paired','timed'):
        print(group, {k:sum(r[k] for r in rows if r['group']==group) for k in rows[0] if k not in ['task','group']})
    # Verify the fresh controls used for diagnosis also match the respective
    # full suite. Any mismatch is reported instead of being silently merged.
    for directory, records in [(folder / 'vertex', before), (folder, after)]:
        for subset in ['browser.csv','effects.csv']:
            if not (directory / subset).is_file():
                continue
            subset_rows = read(directory / subset)
            for key, r in subset_rows.items():
                result = records[key]
                for k in ['live_action_sha256','live_first','live_final','published_first','published_final']:
                    if k in r:
                        assert r[k] == result[k], (directory,key,k,r[k],result[k])
                assert r['native_first'] == result['published_first']
                assert r['native_final'] == result['published_final']
            print(directory.name, subset, len(subset_rows), 'cross-checks')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('folder', type=Path, nargs='?', default=Path(__file__).resolve().parent)
    compare(cli.parse_args().folder)
