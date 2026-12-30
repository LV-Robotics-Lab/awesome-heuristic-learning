"""Compare independent Gymnasium and Chromium runs by hashing their full per-step traces."""
import argparse
import csv
import hashlib
import io
import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
RESULTS = HERE/'results.csv'


def rows(path):
    return [json.loads(line) for line in (path/'episodes.jsonl').read_text().splitlines()]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('native', type=Path)
    p.add_argument('browser', type=Path)
    p.add_argument('--write', action='store_true', help='refresh the 240-row verification ledger')
    args = p.parse_args()
    native = rows(args.native)
    browser = rows(args.browser)
    summary = Counter()
    counts = defaultdict(set)
    seen = set()
    out = io.StringIO()
    fields = ['panel', 'seed', 'policy', 'source', 'steps', 'fall', 'finish', 'return',
              'dx', 'effort', 'events', 'trace_sha256']
    writer = csv.DictWriter(out, fieldnames=fields, lineterminator='\n')
    writer.writeheader()
    for src, run in zip(native, browser, strict=True):
        seed, policy, panel = (src[k] for k in ('seed', 'policy', 'panel'))
        key = seed, policy, panel
        assert key == (run['seed'], run['policy'], run['panel']) and key not in seen
        seen.add(key)
        xp, py = src['expected'], src['native']
        if xp is not None:
            assert all(str(v) == xp[k] for k, v in py.items()), (key, xp, py)
            summary['archive'] += 1
        else:
            assert panel == 'replication' and policy == 'nofoot'
        for name in ['steps', 'fall', 'finish', 'dx', 'return']:
            assert run[name] == py[name], (key, name, run[name], py[name])
        effort = float(py['effort']) if policy == 'gym' else float(np.float32(py['effort']))
        assert run['effort'] == effort
        filename = f'{seed}-{policy}.f64'
        data = (args.native/filename).read_bytes()
        assert len(data) == (run['steps']+1)*32*8
        raw = args.browser/filename
        if raw.exists() and raw.read_bytes() != data:
            a = np.frombuffer(data, '<u8').reshape(-1, 32)
            b = np.fromfile(raw, '<u8').reshape(-1, 32)
            i, j = np.argwhere(a != b)[0]
            raise AssertionError((key, 'step', i, 'column', j, a.view('<f8')[i,j], b.view('<f8')[i,j]))
        assert run['digest'] == hashlib.sha256(data).hexdigest(), key
        required = ['kernel.motor', 'kernel.advance', 'kernel.ray', 'np.clip',
                    'BipedalWalkerHeuristics.step_heuristic' if policy == 'gym' else 'Step.step_heuristic']
        for frame in required:
            assert any(x.endswith(' › '+frame) for x in run['calls']), (key, frame)
        counts[policy].update(run['executed'])
        summary['steps'] += run['steps']
        summary['operations'] += run['operations']
        summary[policy+' finishes'] += int(run['finish'])
        summary[policy+' steps'] += run['steps']
        writer.writerow(dict(panel=panel, seed=seed, policy=policy,
                             source='published' if xp else 'additional',
                             **py, events=run['operations'], trace_sha256=run['digest']))
    if len(browser) == 240:
        assert summary['archive'] == 200 and summary['steps'] == 297074
        for row in browser:
            inactive = set(row['inactive'])
            assert len(inactive) == (0 if row['policy'] == 'gym' else 6)
            assert counts[row['policy']] == set(range(row['lines'])) - inactive
        if args.write:
            RESULTS.write_text(out.getvalue())
        else:
            assert RESULTS.read_text() == out.getvalue(), 'Ledger differs'
    else:
        assert not args.write and 0 < len(browser) < 240
    print(len(browser), 'exact rollouts', dict(summary))


if __name__ == '__main__':
    main()
