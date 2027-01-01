"""Re-run the original four-way mass-switch protocol from verified checkouts."""
import argparse
import hashlib
import importlib.metadata
import json
from pathlib import Path
import platform
import sys


def main(source, audit, output):
    sys.path[:0] = [str(source), str(source/'review'), str(audit/'src')]
    for row in (source/'inertia/frozen.sha256').read_text().splitlines():
        digest, rel = row.split()
        if hashlib.sha256((source/rel).read_bytes()).hexdigest() != digest:
            raise ValueError('Frozen file changed: '+rel)
    from inertia.run import read_key
    from inertia.contest import switches
    from inertia.world import change

    meta = dict(device=platform.machine(), os=platform.system(), python=platform.python_version(),
                packages={p:importlib.metadata.version(p) for p in ('envpool','numpy','mujoco','gymnasium')})
    print(meta, flush=True)
    settings = switches(read_key(source/'inertia/results/seed.txt'))
    ref = [json.loads(line) for line in (source/'inertia/results/changes.jsonl').read_text().splitlines()]
    assert len(ref) == len(settings) == 96 and [v['setting'] for v in ref] == settings
    old = [json.loads(s) for s in output.read_text().splitlines()] if output.exists() else []
    assert len(old) <= 96 and all(x['setting']==settings[i] and x['meta']==meta for i,x in enumerate(old))
    with output.open('a') as dst:
        for i in range(len(old), len(settings)):
            spec = settings[i]
            rows = change(spec)
            assert sorted(rows) == ['adaptive','fixed','raw','threshold']
            print(json.dumps(dict(setting=spec,rows=rows,meta=meta),allow_nan=False), file=dst, flush=True)
            print(i+1, spec['seed'], rows['adaptive']['steps'], flush=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('audit',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    main(args.source.resolve(), args.audit.resolve(), args.output)
