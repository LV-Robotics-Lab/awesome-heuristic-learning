"""Normalize all 26 published tasks, excluding the separate 283 B variant."""
import argparse
import csv
from io import StringIO
from pathlib import Path
import json
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from verify import checked, HERE, PIN

HEAD = ('task', 'bytes', 'seed', 'native', 'published', 'steps', 'ever', 'return')
SUMMARY = ('task', 'bytes', 'published', 'native', 'n', 'ever', 'mean_steps_published',
           'mean_steps_native', 'known_seeds', 'recovered', 'lost', 'first40_match')


def csv_bytes(columns, rows):
    buf = StringIO()
    writer = csv.writer(buf, lineterminator='\n')
    writer.writerow(columns)
    writer.writerows(rows)
    return buf.getvalue().encode()


def report(files, out):
    versions = json.loads((out/'versions.json').read_bytes())
    assert versions['pin'] == PIN
    release = json.loads(files['results/verified.json'])
    assert len(release) == 26
    assert json.loads(files['results/final.json']) == {k: v['file'] for k,v in release.items()}
    results, summary = [], []
    for task, item in release.items():
        size = item['bytes']
        assert size == len(files[item['file']])
        rows = []
        batch = 100 if task.startswith('rs-') else 500
        for lo in range(300000,300500,batch):
            rows.extend(json.loads((out / f'{task}-{lo}-{lo+batch}.json').read_bytes()))
        assert [x['seed'] for x in rows] == list(range(300000,300500))
        assert item['n'] == 500
        nmiss = item['n'] - item['success']
        listed = item['failed']
        assert listed == sorted(set(listed)) and len(listed) == min(nmiss,40)
        known = recovered = lost = 0
        missed = []
        # common.evaluate publishes failed[:40] in increasing seed order.
        for row in rows:
            seed = row['seed']
            passed = int(row['success'])
            if not passed:
                missed.append(seed)
            if nmiss > len(listed) and seed > listed[-1]:
                ref = ''
            else:
                ref = int(seed not in listed)
                known += 1
                recovered += passed and not ref
                lost += ref and not passed
            ever = int(row['any_step']) if 'any_step' in row else ''
            results.append((task, size, seed, passed, ref, row['steps'], ever, row.get('ret','')))
        mean = sum(row['steps'] for row in rows) / 500
        ever = sum(int(row['any_step']) for row in rows) if 'any_step' in rows[0] else ''
        summary.append((task, size, item['success'], 500-len(missed), 500, ever, item['mean_steps'],
                        mean, known, recovered, lost, int(missed[:40] == listed)))
    print('Tasks, bytes, episodes',len(summary),sum(row[1] for row in summary),len(results))
    print('Passes, published and native',*[sum(row[i] for row in summary) for i in (2,3)])
    print('Equal counts, listed misses, mean steps',sum(r[2] == r[3] for r in summary),
          sum(r[-1] for r in summary),sum(abs(r[6]-r[7]) < 1e-8 for r in summary))
    # Record package and interpreter versions without a machine fingerprint.
    return {'results.csv':csv_bytes(HEAD,results), 'tasks.csv':csv_bytes(SUMMARY,summary),
            'versions.json':(json.dumps({k:versions[k] for k in ('pin','python','versions')}, indent=2)+'\n').encode()}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--write',action='store_true')
    args = parser.parse_args()
    for name, data in report(checked(args.checkout), args.out).items():
        if args.write:
            (HERE/name).write_bytes(data)
        elif data != (HERE/name).read_bytes():
            raise SystemExit(f'{name} differs. Compare both runs before replacing any data.')
