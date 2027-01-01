"""Join the official evaluator's native output to the Chrome batch by controller, test and seed."""
from pathlib import Path
import csv
import json
from statistics import mean, median
import sys

HERE = Path(__file__).resolve().parent
TASKS = {'dual': (5000, 50), 'single': (4000, 100), 'backhand': (4200, 24), 'fast': (4300, 24)}
POLICIES = ['compact', 'precision', 'readable']
FOLDER = HERE.parents[1] / 'docs/lab/g1-tennis'


def counts(game):
    m = game['metrics']
    balls = m['serve_records']
    hits = sum(bool(b['landed_target_2p5m']) for b in balls)
    assert len(balls) == m['serves_launched'] <= m['n_serves_planned'] == 8
    return hits, len(balls), int(game['passed'])


def display(g, dual):
    if not g:
        return '—'
    if dual:
        return g['rally_hits']
    hits, n, _ = counts(g)
    return f'{hits}/{n}'


def stats(g, dual):
    if dual:
        return [g['rally_hits'], '', '', '', int(g['physics_ok']), g['end_reason'],
                g['steps'], g['mean_target_err_m']]
    return [*counts(g), int(g['metrics']['never_fell']), int(g['physics_ok']),
            g['physics_reason'] or '', '', g['metrics']['DE_m']]


def report(values, dual):
    if not values:
        return '—'
    if dual:
        hits = [x['rally_hits'] for x in values]
        return [len(values), round(mean(hits), 2), median(hits), max(hits),
                [r['seed'] for r in values if r['rally_hits'] == max(hits)]]
    return [len(values), *[sum(a) for a in zip(*map(counts, values))]]


def collect(root, partial):
    wasm = {}
    for line in (root / 'full.jsonl').read_text().splitlines():
        obj = json.loads(line)
        key = obj['variant'], obj['mode'], obj['seed']
        assert key not in wasm and obj['core'] == 'simd'
        assert obj['result'].get('seed', key[2]) == key[2]
        wasm[key] = obj['result']
    out, records = {}, []
    for variant in POLICIES:
        out[variant] = {}
        for name, (start, n) in TASKS.items():
            dual = name == 'dual'
            p = root / 'b36' / f'{variant}-{start}.json'
            raw = json.loads(p.read_text())['games' if dual else 'episodes'] if p.is_file() else []
            native = {int(r['seed']): r for r in raw}
            if raw:
                assert len(raw) == n and set(native) == set(range(start, start + n))
            rows = out[variant][name] = []
            results = []
            for seed in range(start, start + n):
                a = native.get(seed)
                b = wasm.get((variant, name, seed))
                if b:
                    results.append(b)
                if a and b:
                    records.append([variant, name, seed, *stats(a, dual), *stats(b, dual)])
                rows.append([seed, display(a, dual), display(b, dual)])
            print(variant, name, report(raw, dual), report(results, dual))
    if not partial:
        assert len(records) == len(wasm) == len(POLICIES) * sum(n for start, n in TASKS.values())
        cols = ['on_target', 'launched', 'passed', 'never_fell', 'physics_ok', 'reason', 'rally_steps', 'error_m']
        with (HERE / 'compare.csv').open('w', newline='') as f:
            writer = csv.writer(f, lineterminator='\n')
            writer.writerow(['controller', 'task', 'seed'] +
                            [f'{platform}_{k}' for platform in ['native', 'chrome'] for k in cols])
            writer.writerows(records)
    (FOLDER / 'results.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    collect(Path(sys.argv[1]), '--partial' in sys.argv)
