"""Compare the Chrome runs with the released records. No simulator dependency."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path


def key(row):
    return row['task'], row['revision'], row['shifted'], row['result']['seed']


def load(rows):
    mapping = {}
    for row in rows:
        id_ = key(row)
        if id_ in mapping:
            raise ValueError(f'Duplicate record {id_}')
        mapping[id_] = row
    return mapping


def summarize(group, runs):
    key_, plan, revision = group
    counts = Counter()
    diffs = []
    maxdelta = defaultdict(float)
    maxerror = 0
    actual = Counter()
    for observed, ref in runs:
        a, b = observed['result'], ref['result']
        assert key(observed) == key(ref)
        assert observed['steps'] == round(a['seconds'] * 500)
        counts['steps'] += observed['steps']
        counts['published_passes'] += b['passed']
        counts['chrome_passes'] += a['passed']
        counts['same_verdict'] += a['passed'] == b['passed']
        counts['same_reason'] += a.get('reason') == b.get('reason')
        maxerror = max(maxerror, a.get('max_error_mm', 0))
        if plan != 'development':
            counts['same_duration'] += a['seconds'] == b['seconds']
            counts['all_rounded_fields_equal'] += a == b
            for k in set(a) & set(b):
                if k in {'passed', 'seed'}:
                    continue
                if isinstance(b[k], (int, float)):
                    maxdelta[k] = max(maxdelta[k], round(abs(a[k] - b[k]), 8))
            if key_ == 'disturb':
                actual[a.get('push_target', 'none')] += 1
                counts['same_trigger'] += all(a.get(k) == b[k] for k in ['push_step', 'push_index', 'push_target'])
            if key_ == 'marker':
                counts['same_insertion_steps'] += a.get('insertion_steps') == b['insertion_steps']
        if (a['passed'] != b['passed'] or a.get('reason') != b.get('reason') or
                ('seconds' in b and a['seconds'] != b['seconds'])):
            diffs.append(dict(task=key_, plan=plan, revision=revision, published=b, chrome=a))
    out = dict(task=key_, plan=plan, revision=revision, trials=len(runs), **counts)
    if plan != 'development':
        out['largest_chrome_error_mm'] = maxerror
        out['largest_absolute_difference'] = dict(sorted(maxdelta.items()))
    if actual:
        out['push_targets'] = dict(actual)
    return out, diffs


def aggregate(args):
    source = args.published.read_bytes()
    reference = load(json.loads(source))
    actual = load(json.loads(line) for line in args.chrome.read_text().splitlines() if line.strip())
    assert len(reference) == 5600
    if args.partial:
        assert actual.keys() <= reference.keys()
    else:
        assert actual.keys() == reference.keys(), (len(reference), len(actual))
    groups = defaultdict(list)
    output = hashlib.sha256()
    for k, ref in reference.items():
        if k not in actual:
            continue
        row = actual[k]
        output.update((json.dumps(row, sort_keys=True, separators=(',', ':')) + '\n').encode())
        task, revision, shifted, _ = k
        plan = ('shifted' if shifted else 'standard') if 'seconds' in ref['result'] else 'development'
        groups[task, plan, revision].append((row, ref))
    tables, exceptions = [], []
    for group, runs in groups.items():
        count = 200 if group[1] == 'development' else 500
        assert len(runs) == count or args.partial
        summary, diffs = summarize(group, runs)
        tables.append(summary)
        exceptions.extend(diffs)
        print(*group, len(runs), summary['published_passes'], summary['chrome_passes'],
              summary.get('all_rounded_fields_equal', '-'), len(diffs))
    data = dict(chrome_version=args.version, mujoco='4.2.0', trials=len(actual),
                steps=sum(r['steps'] for r in tables), published_sha256=hashlib.sha256(source).hexdigest(),
                ordered_result_sha256=output.hexdigest(), groups=tables, differences=exceptions)
    if args.out:
        assert not args.partial
        args.out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    if args.compare:
        saved = json.loads(args.compare.read_text())
        for k in ['published_sha256', 'ordered_result_sha256', 'groups', 'differences']:
            assert saved[k] == data[k], f'Differs from original Chrome run in {k}. Compare reports.'
    print('Trials', len(actual), 'steps', data['steps'], 'verdict/reason/time exceptions', len(exceptions))
    print('Ordered hash', data['ordered_result_sha256'])


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('published', type=Path)
    p.add_argument('chrome', type=Path)
    p.add_argument('--out', type=Path)
    p.add_argument('--version', default='unspecified')
    p.add_argument('--compare', type=Path)
    p.add_argument('--partial', action='store_true')
    aggregate(p.parse_args())
