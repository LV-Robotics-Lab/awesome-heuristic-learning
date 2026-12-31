"""Compare every value by group and seed without relying on row order."""
import csv
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path


def collect(file):
    with file.open() as f:
        rows = list(csv.DictReader(f))
    data = {(r['group'], int(r['seed'])): r for r in rows}
    assert len(rows) == len(data) == 2000
    return data


def digest(d):
    rows = [d[k] for k in sorted(d)]
    return hashlib.sha256(json.dumps(rows, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


if __name__ == '__main__':
    original = collect(Path(sys.argv[1])/'results/frozen/final.csv')
    result = collect(Path(sys.argv[2]))
    assert original.keys() == result.keys()
    delta = Counter(field for k, row in result.items() for field, v in row.items()
                    if v != original[k][field])
    counts = Counter(r['group'] + '/' + r['reason'] for r in result.values())
    print(json.dumps(dict(trials=len(result), distinct_seeds=len({s for g,s in result}),
                          published_sha256=digest(original), native_sha256=digest(result),
                          mismatched_fields=delta, counts=counts,
                          failures=[v for v in result.values() if v['ok'] == '0']), indent=2))
