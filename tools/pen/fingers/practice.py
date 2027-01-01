"""Audit each original development run against the saved native result."""
from argparse import ArgumentParser
from pathlib import Path

import reference
from compare import rows, table


def audit(source, folder):
    _, hashes = reference.checked(source)
    plan, original = reference.cases(source, hashes)
    results = []
    for key, archived in sorted(original.items()):
        native = rows(folder, key, 'T', reference.SIZE)
        assert len(native) == len(archived) == reference.SIZE
        def expected_tick(time):
            return '' if time is None else str(round(time * 200))
        def same(row, logged):
            return (int(row['seed']) == logged['seed']
                    and int(row['passed']) == logged['passed']
                    and float(row['turns']) == logged['turns']
                    and bool(row['touch']) == logged['touched']
                    and row['touch'] == expected_tick(logged['touchTime'])
                    and row['floor'] == expected_tick(logged['hitTime'])
                    and int(row['warning']) == logged['warning'])
        results.append(dict(
            group=key, script=plan['groups'][key]['script'],
            matched_pair=int(key.endswith('t') and key[:2]+'g' in plan['groups']),
            n=len(native), reference_pass=sum(r['passed'] for r in archived),
            native_pass=sum(int(r['passed']) for r in native),
            identical=sum(same(a,b) for a,b in zip(native, archived, strict=True))))
    return results


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('native',type=Path)
    parser.add_argument('--out',type=Path,default=reference.HERE/'practice.csv')
    args = parser.parse_args()
    items = audit(args.source.resolve(), args.native)
    args.out.write_bytes(table(items))
    matched = [r for r in items if r['matched_pair']]
    assert len(matched)==11
    print(sum(r['native_pass'] for r in matched), '/', sum(r['n'] for r in matched), 'matched-pair passes')
    print(sum(r['identical'] for r in items), '/', sum(r['n'] for r in items), 'archive matches')
