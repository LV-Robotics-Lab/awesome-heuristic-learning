"""Compare the author’s native score reports against independent Chrome runs."""
from pathlib import Path
import argparse
import json

KEYS = ['reserve-47', 'held-92', 'held-142', 'held-115', *[f'held-{i}' for i in range(8)]]
METRICS = ['first', 'carried', 'inside', 'closures', 'two_pad_samples', 'all_samples']


def metrics(report):
    return {k: report[k] for k in METRICS} | {'steps': round(report['seconds'] * 1000)}


def compare(root, results):
    rows, versions = [], set()
    for key in KEYS:
        for mode in ('golf', 'one'):
            tag = ('one.' if mode == 'one' else '') + key
            native = json.loads((root / f'native-{mode}' / key / 'score.json').read_text())
            run = json.loads((results / (tag + '.json')).read_text())
            assert run['rule'] == (13 if mode == 'one' else 20) and run['key'] == key
            versions.add(tuple(run[k] for k in ('browser', 'numpy', 'scipy', 'mujoco')))
            assert run['result']['total'] == native['total'] == 1
            q = run['history'][0]['proposal']
            rows.append(dict(scene=key, program=mode+'.py', native=metrics(native),
                             browser=metrics(run['result']), candidate_scores=run['scored'],
                             first_reach_mm=round((q['height'] - q['z']) * 1000, 3),
                             capped_mm=round(q['depth'] * 1000, 3) if mode == 'golf' else None))
    assert len(versions) == 1
    return dict(upstream='bde6ded5bc0a2cdc97c6215ded418e6f6e8dee51',
                browser_versions=dict(zip(('Chrome', 'numpy', 'scipy', 'mujoco'), versions.pop())),
                matching={k: sum(r['native'][k] == r['browser'][k] for r in rows) for k in METRICS},
                trials=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path, help='parent of native-golf and native-one')
    parser.add_argument('results', type=Path, help='output of check.mjs')
    args = parser.parse_args()
    print(json.dumps(compare(args.root, args.results), indent=2))
