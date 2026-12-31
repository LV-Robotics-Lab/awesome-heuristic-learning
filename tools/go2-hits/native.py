"""Re-run the frozen C++ policy in the author's simulator, with no parallel workers."""
import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path


def run(root, out, count):
    frozen = root / 'results/frozen'
    required = json.loads((frozen / 'manifest.json').read_text())['sha256']
    for name in ('policy.cpp', 'unitree/go2.xml', 'model/go2.xml', 'sim.py'):
        if hashlib.sha256((root / name).read_bytes()).hexdigest() != required[name]:
            raise ValueError(name)
    sys.path.insert(0, str(root.resolve()))
    import sim
    assert sim.mj.__version__ == '4.2.0' and sim.np.__version__ == '2.6.0'
    published = list(csv.DictReader((frozen / 'final.csv').open()))
    key = lambda r: (int(r['seed']), r['group'])
    cases = {key(r): r for r in published}
    assert len(cases) == len(published) == 2000
    prior = list(csv.DictReader(out.open())) if out.exists() else []
    done = {key(r) for r in prior}
    assert len(prior) == len(done) and done <= cases.keys()
    with out.open('a', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=published[0].keys(), lineterminator='\n')
        if not prior:
            writer.writeheader()
        for seed, group in sorted(cases, key=lambda k: (k[0] not in (90031000, 90031399, 90031174), k)):
            if (seed, group) in done:
                continue
            if len(done) >= count:
                break
            r, _ = sim.run(seed, group=group)
            writer.writerow(r)
            stream.flush()
            done.add((seed, group))
            want = cases[seed, group]
            if r['reason'] != want['reason'] or len(done) % 100 == 0:
                print(len(done), seed, group, r['reason'], want['reason'], flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root', type=Path)
    p.add_argument('out', type=Path)
    p.add_argument('--count', type=int, default=2000)
    a = p.parse_args()
    run(a.root, a.out, a.count)
