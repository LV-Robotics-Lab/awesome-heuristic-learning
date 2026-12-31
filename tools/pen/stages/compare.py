"""Join trial ledgers by test group, diameter, controller and release. Never join by row."""
import argparse
from collections import defaultdict
import csv
import hashlib
import json
from pathlib import Path

from native import BATCH, NAMES, cases

SOURCE = {
    'new_16mm.csv': 'c74e8c12c33c48a8bb011d0647065be51eba1e7e3b6f9e488d02516808e2e23e',
    'new_17.6mm.csv': '635246f7d93e5f8011928814ebfc8dffea808f96419bc1cc8e8889e6e8ecd2ae',
    'public_16mm.csv': '077acf1e6257c95e00ff0ea05afca62621d7ccee85aee2c4f84145fb1fca48d9',
    'public_17.6mm.csv': '3437bb45437976fded4e23ac77e4fadeda22198f85aacd6c8ad215698293bb9d',
    'wider_16mm.csv': '2fc45993906d9d3026af0ea2a1558cce8e80fa4e6db5c4c35fec4c867862d06a',
}
KEY = ['batch', 'mm', 'variant', 'seed']


def enter(d, k, row):
    assert k not in d and None not in row and None not in row.values(), k
    d[k] = row


def published(root):
    inverse = {name: prog for prog, name in NAMES.items()}
    results = {}
    for filename, sha in SOURCE.items():
        path = root / 'results' / filename
        assert hashlib.sha256(path.read_bytes()).hexdigest() == sha
        batch, mm = filename[:-6].split('_')
        for row in csv.DictReader(path.read_text().splitlines()):
            seed = int(row['seed'])
            first, count = BATCH[batch]
            assert first <= seed < first + count
            assert float(row['pen_mm']) == float(mm)
            assert float(row['spread']) == (1.5 if batch == 'wider' else 1)
            assert row['passed'] in ['0', '1']
            enter(results, (batch, mm, inverse[row['program']], seed), row)
    assert len(results) == 6784
    return results


def load(paths, wanted):
    out = {}
    for path in paths:
        with path.open() as f:
            for r in csv.DictReader(f):
                k = (*[r[c] for c in KEY[:3]], int(r['seed']))
                if k[0] in wanted:
                    assert r['pass'] in ['0', '1']
                    enter(out, k, r)
    return out


def decisions(path):
    index = {}
    with path.open() as f:
        for row in csv.DictReader(f):
            tag = row['grip']
            if tag.startswith('look'):
                continue
            variant = {'settle': 'hold', 'settle-skip': 'skip'}.get(tag)
            if variant is None:
                variant = 'thick' if tag.endswith('thick') else 'base' if tag.endswith('base') else 'spin'
            enter(index, (row['batch'], variant, int(row['seed'])), row)
    return index


def report(root, work, dest, groups):
    dest.mkdir(parents=True, exist_ok=True)
    pubs = published(root)
    targets = decisions(work / 'decisions.csv')
    jobs = [k for k in cases() if k[0] in groups]
    native = load([work/'native-j.csv', work/'native-g.csv'], groups)
    web = load([work/'chrome.csv'], groups)
    assert native.keys() == web.keys() == set(jobs), (len(jobs), len(native), len(web))
    rows, conditions, verdicts = [], defaultdict(list), {}
    for k in jobs:
        batch, mm, prog, seed = k
        p, n, b = pubs.get(k), native[k], web[k]
        assert (p is not None) == (prog in ['spin', 'base', 'thick'])
        d = targets[(batch, prog, seed)]
        # Chrome hashes the return *before* the optional hold is taken out.
        assert d['web_targets'] == b['targets'] and d['native_targets'] == n['targets'], k
        if prog == 'skip':
            assert d['native_targets'] == d['effective_web_targets']
        assert int(n['intro']) == int(b['intro']) == (0 if prog == 'skip' else int(d['intro']))
        assert int(n['loop']) == int(b['loop']) == int(d['loop'])
        assert b['bucket'] == d['bucket'] and (b['weak'] or '-1') == d['weak']
        assert int(b['step']) <= 12000 and (not b['floor'] or b['floor'] == b['step'])
        assert int(b['pass']) == int(bool(b['touch']) and not b['floor'] and float(b['turns']) >= 10)
        vals = [int(p['passed']) if p else None, int(n['pass']), int(b['pass'])]
        verdicts[k] = vals
        conditions[k[:3]].append((vals, abs(float(b['turns']) - float(n['turns']))))
        rows.append([*k, *vals, p['turns'] if p else '', n['turns'], b['turns'], b['step'],
                     b['touch'], b['floor'], b['intro'], b['loop'], b['weak'], b['bucket'],
                     d['max_delta'], d['float64_changed'], b['solver']])
    with (dest/'trials.csv').open('w') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow([*KEY, 'published_pass', 'native_pass', 'chrome_pass', 'published_turns',
                    'native_turns', 'chrome_turns', 'chrome_steps', 'first_touch', 'floor_step',
                    'intro_ticks', 'loop_ticks', 'weak', 'bucket', 'max_target_delta_rad',
                    'targets_changed', 'solver'])
        w.writerows(rows)

    summary = []
    for c, pairs in sorted(conditions.items()):
        vals = [v for v, _ in pairs]
        match = [v for v in vals if v[0] is not None]
        entry = dict(zip(KEY[:3], c))
        entry.update(trials=len(vals), native=sum(v[1] for v in vals), chrome=sum(v[2] for v in vals),
                     discrepancies=sum(v[1] != v[2] for v in vals),
                     max_turn_delta=round(max(x for _, x in pairs), 9))
        if match:
            entry.update(published=sum(v[0] for v in match),
                         native_vs_author=sum(v[1] != v[0] for v in match),
                         chrome_vs_author=sum(v[2] != v[0] for v in match))
        if c[2] in ['spin', 'hold']:
            ref = 'base' if c[2] == 'spin' else 'skip'
            cohort = [(v, verdicts[(c[0], c[1], ref, k[3])]) for k, v in verdicts.items() if k[:3] == c]
            entry['versus'] = ref
            for j, label in [(1, 'native'), (2, 'chrome')]:
                entry[label + '_gains'] = sum(a[j] > b[j] for a, b in cohort)
                entry[label + '_losses'] = sum(a[j] < b[j] for a, b in cohort)
        summary.append(entry)
    (dest/'summary.json').write_text(json.dumps(summary, indent=2) + '\n')
    print('matched', len(rows), 'trials with', sum(x['discrepancies'] for x in summary),
          'native vs Chrome differences')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    for field in ['josephi', 'work', 'destination']:
        ap.add_argument(field, type=Path)
    ap.add_argument('--groups', choices=BATCH, nargs='+', default=list(BATCH))
    args = ap.parse_args()
    report(args.josephi, args.work, args.destination, args.groups)
