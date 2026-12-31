"""Rebuild paired push inputs with Copula Lab's scene factory and check xbsheng's raw logs."""
import argparse
import csv
from collections import Counter
import gzip
import json
from pathlib import Path
import sys

import numpy as np

from prepare import OUT, PIN, compact, digest, gzip_bytes, spec

AUDIT = '243c261874610b4852f094581a49aaf317eeaf3e'
LOGS = {
    1: ('paired-holdout', '00329afa03ec89159d09aef9fa95337fcc550ac9885b9caad102c0e096160561'),
    2: ('strength-confirmatory', '74c4cd4c559e5e1f77d9586f03ec9105e083eed6f142c0965c247d76523b3f7a'),
}


def load(root, path, scale):
    assert digest((root/'sim/env.py').read_bytes()) == 'ad1a6060f4bc2ea24db872dc6d1418c675d5f57c2caf3d7bb9cbf734038efc3e'
    assert digest((root/'sim/letters.py').read_bytes()) == '691b4fbf10f3208398852590bc8aff9b06dc1da3372dbb2dbc605254315b3cf5'
    name, sha = LOGS[scale]
    data = (path / 'audit-results' / (name + '.json')).read_bytes()
    assert digest(data) == sha
    log = json.loads(data)
    assert log['upstream'] == PIN
    assert log['policy_sha256'] == digest((root/'sim/policy.py').read_bytes()) == digest((OUT/'center.txt').read_bytes())
    assert log['eval_sha256'] == digest((root/'sim/eval.py').read_bytes())
    assert log['trials'] == 100 and log['first_seed'] == 10000 * scale
    if scale == 1:
        return {(row['seed'], rev): row['reverse_y' if rev else 'stock']
                for row in log['records'] for rev in (False, True)}
    return {(row['seed'], row['direction'] == 'reverse_y'): row for row in log['records']}


def uniform(rng, lo, hi):
    # Linux reference draws round the multiply and add separately. On ARM,
    # default_rng().uniform can fuse them, changing a near-contact trajectory.
    return lo + (hi - lo) * float(rng.random())


def linux_draws(seed):
    # sim/env.py:scene and sim/eval.py:trial with the same two independent RNGs.
    rng = np.random.default_rng(seed)
    order = rng.permutation(4)
    if np.array_equal(order, np.arange(4)):
        order = order[::-1]
    xyz = [[(int(j)-1.5)*.107 + uniform(rng, -.006, .006),
            uniform(rng, -.003, .03), uniform(rng, -.30, .30)] for j in order]
    rng = np.random.default_rng(seed + 107)
    placed = int(rng.integers(2))
    approach = int(rng.integers(placed, 4))
    target = int(rng.integers(approach)) if placed else approach
    delay = int(rng.integers(80, 240))
    push_x = uniform(rng, -.012, .012)
    push_y = (-1 if placed else 1) * uniform(rng, .183, .199)
    return xyz, [placed, approach, target, delay, push_x, push_y]


def paired(root, audit):
    sys.path.insert(0, str(root.resolve()))
    template = json.loads(gzip.decompress((OUT/'disturb.bin').read_bytes()))
    rows = []
    reference = []
    for scale in LOGS:
        records = load(root, audit, scale)
        assert len(records) == 200
        for seed in range(10000*scale, 10000*scale+100):
            scene, (xyz, _, kick) = spec('jepa_perturb', seed)
            assert all(v == template[k] for k, v in scene.items())
            positions, impact = linux_draws(seed)
            assert np.max(np.abs(np.subtract(positions, xyz))) < 1e-15
            assert impact[:4] == kick[:4] and np.max(np.abs(np.subtract(impact, kick))) < 1e-15
            rows.append([positions, impact])
            placed, approach, target, delay, x, y = impact
            for reverse in (False, True):
                result = records[seed, reverse]
                assert result['seed'] == seed
                assert result['audit_target'] == ('placed' if placed else 'active')
                assert result['audit_approach'] == approach and result['audit_index'] == target
                assert result['audit_delay'] == delay
                expected = [x*scale, (-y if reverse else y)*scale]
                assert result['audit_push'] == expected
                assert result['audit_triggered'] and result['audit_measured']
                reference.append(dict(task='disturb', shifted=False, revision='center',
                                      force=scale, flip=reverse, result=result))
    return compact(rows), reference


def summaries(rows):
    results = {(r['force'], r['result']['seed'], r['flip']): r['result'] for r in rows}
    assert len(results) == len(rows) == 400
    out = []
    for scale in LOGS:
        pairs = [(results[scale, s, False], results[scale, s, True])
                 for s in range(10000*scale, 10000*scale+100)]
        for target in ('all', 'placed', 'active'):
            subset = [(a, b) for a, b in pairs if target == 'all' or a['push_target'] == target]
            assert all(a['push_target'] == b['push_target'] for a, b in subset)
            counts = Counter((a['passed'], b['passed']) for a, b in subset)
            out.append(dict(scale=scale, target=target, pairs=len(subset),
                            stock=sum(a['passed'] for a, _ in subset),
                            reverse=sum(b['passed'] for _, b in subset),
                            both=counts[True, True], stock_only=counts[True, False],
                            reverse_only=counts[False, True], neither=counts[False, False]))
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('copula', type=Path)
    p.add_argument('audit', type=Path)
    p.add_argument('--write', action='store_true', help='Regenerate the browser inputs')
    p.add_argument('--references', type=Path)
    p.add_argument('--chrome', type=Path)
    p.add_argument('--report', type=Path)
    p.add_argument('--native', type=Path)
    p.add_argument('--unfused', type=Path)
    p.add_argument('--csv', type=Path)
    args = p.parse_args()
    data, reference = paired(args.copula, args.audit)
    pack = OUT/'paired.bin'
    if args.write:
        pack.write_bytes(gzip_bytes(data))
    assert gzip.decompress(pack.read_bytes()) == data
    print(digest(data), len(reference), 'trials')
    source = summaries(reference)
    print(source[0], source[3])
    if args.references:
        args.references.write_bytes(compact(reference))
    if not args.chrome:
        return
    rows = [json.loads(line) for line in args.chrome.read_text().splitlines()]
    key = lambda r: (r['force'], r['result']['seed'], r['flip'])
    ref = {key(row): row['result'] for row in reference}
    report = dict(audit=AUDIT, upstream=PIN, inputs=digest(data), trials=len(rows),
                  published=source, browser=summaries(rows))
    assert {key(r) for r in rows} == ref.keys()
    for field in ('passed', 'reason', 'push_index', 'push_step', 'push_target', 'seconds', 'push_mm'):
        report[field+'_differences'] = [key(r) for r in rows
                                       if ref[key(r)].get(field) != r['result'].get(field)]
        print(field, len(report[field+'_differences']), 'differences')
    fields = ['passed', 'reason', 'seconds', 'push_mm', 'push_step']
    versions = {'published': ref, 'chrome': {key(r): r['result'] for r in rows}}
    report['browser_steps'] = sum(r['steps'] for r in rows)
    assert not report['push_index_differences'] and not report['push_target_differences']
    for version, filename in [('native', args.native), ('unfused', args.unfused)]:
        if not filename:
            continue
        native = [json.loads(line) for line in filename.read_text().splitlines()]
        versions[version] = lookup = {key(r): r['result'] for r in native}
        assert lookup.keys() == ref.keys()
        assert all(lookup[k]['push_index'] == ref[k]['push_index'] and
                   lookup[k]['push_target'] == ref[k]['push_target'] for k in ref)
        changes = {field: [k for k in ref if lookup[k].get(field) != ref[k].get(field)]
                   for field in fields + ['audit_push']}
        report[version] = dict(results=summaries(native), differences=changes)
        print(version, {k: len(v) for k, v in changes.items()})
        if version == 'unfused':
            assert not changes['audit_push']
    if args.csv:
        header = ['scale', 'seed', 'direction', 'target', 'letter']
        with args.csv.open('w', newline='') as f:
            writer = csv.writer(f, lineterminator='\n')
            writer.writerow(header + [v+'_'+field for v in versions for field in fields])
            for k, r in ref.items():
                scale, seed, flip = k
                info = [scale, seed, 'reverse_y' if flip else 'stock', r['push_target'],
                        'JEPA'[r['push_index']]]
                writer.writerow(info + [v[k].get(field, '') for v in versions.values() for field in fields])
    if args.report:
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')


if __name__ == '__main__':
    main()
