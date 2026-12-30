"""Single-process native evaluation of the release's 2,500 holdout seeds."""
import argparse
from collections import Counter
import json
from pathlib import Path
import sys
import time

import mujoco
import numpy as np

from compare import differences, GOLDEN, verified
from prepare import plan, PIN


def run(root, out, save):
    starts = plan(root)
    sys.path.insert(0, str(root))
    from sim.eval import trial

    assert (mujoco.__version__, np.__version__) == ('4.2.0', '2.5.5')
    out.mkdir(exist_ok=True, parents=True)
    meta = dict(commit=PIN, python=sys.version.split()[0],
                mujoco=mujoco.__version__, numpy=np.__version__)
    info = out/'native-versions.json'
    if info.exists():
        assert json.loads(info.read_bytes()) == meta
    else:
        info.write_text(json.dumps(meta, indent=2)+'\n')
    log = out/'native.jsonl'
    done = {}
    if log.exists():
        for line in log.read_text().splitlines():
            row = json.loads(line)
            key = row['task'], row['layout']
            assert key not in done
            done[key] = row['result']
    t0 = time.monotonic()
    tasks = {}
    with log.open('a') as f:
        for t, (name, digest) in GOLDEN.items():
            refs = verified(root/'evidence/holdout-fresh'/(name+'.json'), digest)
            rec = tasks[t] = dict(trials=0, passed=0, steps=0, warnings=0,
                                  same_verdict=0, same_record=0, differing_fields=Counter())
            assert len(refs) == len(starts[t])
            for i, (seed, ref) in enumerate(zip(starts[t], refs), start=1):
                if (t, i) in done:
                    result = done[t, i]
                else:
                    result = trial((name, seed, 'JEPA'))
                    print(json.dumps(dict(task=t, layout=i, result=result)), file=f, flush=True)
                assert result['seed'] == ref['seed'] == seed
                rec['trials'] += 1
                rec['passed'] += result['passed']
                rec['steps'] += round(result['seconds']*500)
                rec['warnings'] += result.get('reason') == 'solver warning'
                rec['same_verdict'] += result['passed'] == ref['passed']
                rec['same_record'] += result == ref
                rec['differing_fields'].update(differences(result, ref).keys())
                if i%50 == 0 or result != ref:
                    print(t, i, rec['passed'], rec['same_record'], round(time.monotonic()-t0,1), flush=True)
    summary = json.dumps(dict(versions=meta, tasks=tasks), indent=2)+'\n'
    print(summary, end='')
    if save:
        save.write_text(summary)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--save', type=Path)
    args = parser.parse_args()
    run(args.source.resolve(), args.out, args.save)
