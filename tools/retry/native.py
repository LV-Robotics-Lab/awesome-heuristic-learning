"""Run only the offline five-way timer comparison, one initial state at a time."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import time

import mujoco
import numpy

REV = '3d72560856f995cd3e156a28f2f759b825978ed8'
FILES = ['rules/supervisor_b.py', 'timed.py', 'workcell.py', 'sensors.py', 'retry_probe.py',
         'src/robot_lab/controller.py', 'src/robot_lab/evaluation.py', 'src/robot_lab/simulation.py',
         'assets/workcell.xml', 'configs/exp001.toml', 'timed-v1/roster.json']


def manifest(root):
    files = {path: hashlib.sha256((root / path).read_bytes()).hexdigest() for path in FILES}
    for path in ('timed-v1/inputs.json', 'freeze/inputs.json'):
        for key, digest in json.loads((root / path).read_bytes())['files'].items():
            if key in files:
                assert digest == files[key], key
    return dict(repo='mpuig/gw-robotlab-exp-002', sha=REV, files=files)


def main(root, dest, export, subset):
    assert sys.version_info[:3] == (3, 12, 11)
    assert numpy.__version__ == '2.6.0' and mujoco.mj_versionString() == '4.2.0'
    data = manifest(root)
    if export:
        file = Path(__file__).parents[2] / 'docs/lab/retry/manifest.js'
        file.write_text("export default " + json.dumps(data, indent=2) + ";\n")
    sys.path.insert(0, str(root))
    from timed import run
    rows = json.loads((root / 'timed-v1/roster.json').read_bytes())['cases']
    assert len(rows) == len({x["id"] for x in rows}) == 100
    done = set()
    if dest.exists():
        for s in dest.read_text().splitlines():
            x = json.loads(s)
            done.add((x['id'], x['view']))
    clock = time.monotonic()
    with dest.open('a') as out:
        for i, row in enumerate(rows, 1):
            if subset and row['id'] not in subset:
                continue
            views = [(row['id'], v) in done for v in ('clear', 'partial')]
            if all(views):
                continue
            assert not any(views), "Incomplete pair"
            out.write(run(row))
            out.flush()
            print(i, row['id'], round(time.monotonic() - clock, 2), flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('upstream', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--manifest', action='store_true')
    p.add_argument('--cases', nargs='*')
    a = p.parse_args()
    main(a.upstream.resolve(), a.output, a.manifest, a.cases)
