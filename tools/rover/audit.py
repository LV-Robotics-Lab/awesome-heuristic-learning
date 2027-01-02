#!/usr/bin/env python3
"""Pair complete native and Chrome trial sets using the public case definitions."""
import argparse
import csv
import gzip
import io
import json
import math
import re
import subprocess
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
METRICS = 'outcome legs ticks distance_cm clear_cm rotations reverse wait first_wait first_drive first_reverse hash'.split()
TRACE = ['first_crawl', 'max_error_cm', 'observations']
STATES = ('success', 'collision', 'timeout')


def read(path, expected):
    records = {}
    with path.open() as stream:
        for line in stream:
            row = json.loads(line)
            key = row['case']
            if key not in expected or key in records:
                raise ValueError(f'{path} unexpected or duplicate case {key}')
            n = 4 if expected[key]['Heading'] == 'loop' else 1
            if (row['outcome'] not in STATES or not 0 <= row['legs'] <= n
                    or (row['legs'] == n) != (row['outcome'] == 'success')
                    or not re.fullmatch('[a-f0-9]{64}', row['hash'])
                    or row['ticks'] <= 0
                    or not all(math.isfinite(row[k]) for k in METRICS[1:-1])):
                raise ValueError(f'{path} invalid record {key}')
            records[key] = row
    missing = expected.keys() - records.keys()
    if missing:
        raise ValueError(f'{path} missing {len(missing)} cases including {min(missing)}')
    return records


def summary(groups, pairs):
    def count(rows, field):
        return sum(a[field] == b[field] for a, b in rows)

    def outcomes(rows, side):
        return ' / '.join(str(sum(pair[side]['outcome'] == s for pair in rows)) for s in STATES)

    changed = [(a, b) for a, b in pairs if a['outcome'] != b['outcome']]
    flips = sum((a['outcome'] == 'success') != (b['outcome'] == 'success') for a, b in changed)
    lines = [
        '# Muse Rover paired simulation results', '',
        f'Of {len(pairs):,} cases, {count(pairs, "outcome"):,} matched on outcome, '
        f'{len(pairs)-flips:,} on success versus failure, {count(pairs, "ticks"):,} on tick count '
        f'and {count(pairs, "hash"):,} on the SHA-256 of the full result JSON.', '',
        '## Results by condition', '',
        'Each triple gives successes / collisions / timeouts. Loops count once per trial. '
        'The final column counts differing outcomes across runtimes.', '',
        '| Policy | Scenario | Condition | Seeds | Native Go | Chrome Wasm | Differences |',
        '|---|---|---|---|---:|---:|---:|',
    ]
    for (version, mode, condition, _), rows in sorted(groups.items(), reverse=True):
        seeds = sorted(int(a['case'].split('-')[-1]) for a, _ in rows)
        label = (f'{seeds[0]}–{seeds[-1]}' if seeds[-1]-seeds[0]+1 == len(seeds)
                 else ', '.join(map(str, seeds)))
        lines.append(f'| v{version} | {mode} | {condition} | {label} | {outcomes(rows, 0)} | '
                     f'{outcomes(rows, 1)} | {len(rows)-count(rows, "outcome")} |')
    loops = [p for p in pairs if p[0]['case'].startswith('62-loop-')]
    legs = [sum(p[i]['legs'] for p in loops) for i in range(2)]
    lines.extend(['', f'Of {4*len(loops)} planned v62 loop legs, native Go completed {legs[0]} '
                  f'and Chrome completed {legs[1]}. The first failure stops a loop.', '',
                  '## Cases with different outcomes', '',
                  '| Case | Route | Native Go | Chrome Wasm |',
                  '|---|---|---|---|'])
    for a, b in changed:
        lines.append(f'| {a["case"]} | {a["route"]} | {a["outcome"]} | {b["outcome"]} |')
    return '\n'.join(lines) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runs', type=Path)
    parser.add_argument('output', type=Path, nargs='?', default=HERE / 'results')
    args = parser.parse_args()
    script = """import {key,trials} from './bench.mjs';
    console.log(JSON.stringify(trials().map(q => [key(q),q])))"""
    cases = dict(json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', script], cwd=HERE)))
    native, chrome = [read(args.runs / (name + '.jsonl'), cases) for name in ('native', 'chrome')]
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator='\n')
    writer.writerow(['case', 'revision', 'scenario', 'condition', 'seed', 'route']
                    + ['native_' + k for k in METRICS] + ['chrome_' + k for k in METRICS + TRACE])
    groups, pairs = defaultdict(list), []
    for key, q in cases.items():
        a, b = native[key], chrome[key]
        if a['route'] != b['route'] or not all(math.isfinite(b[k]) for k in TRACE):
            raise ValueError(f'Route mismatch or invalid trace for {key}')
        group = (q['Revision'], q['Heading'], q['Degrade'])
        seed = q['Seed']
        groups[group + (seed // 100,)].append((a, b))
        pairs.append((a, b))
        writer.writerow([key, *group, seed, a['route']] + [a[k] for k in METRICS]
                        + [b[k] for k in METRICS + TRACE])
    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / 'trials.csv.gz').open('wb') as stream:
        with gzip.GzipFile(filename='', fileobj=stream, mode='wb', mtime=0) as out:
            out.write(buf.getvalue().encode())
    (args.output / 'summary.md').write_text(summary(groups, pairs), encoding='utf-8')


if __name__ == '__main__':
    main()
