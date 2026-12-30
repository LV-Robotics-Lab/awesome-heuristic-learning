"""Run the pinned upstream holdout evaluator and retain its per-trial rows."""
import hashlib
import json
import os
import sys
from pathlib import Path
from eval import benchmark
import mujoco
import numpy

HERE=Path(__file__).resolve().parent
ROOT=Path(benchmark.__file__).resolve().parents[1]
SOURCE=json.loads((HERE/'sources.json').read_text())

def check():
    for name,sha in SOURCE['sha256'].items():
        assert hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==sha, name
    assert mujoco.__version__=='4.2.0' and numpy.__version__=='2.6.0'
    assert sys.version_info[:2]==(3,12)

def main(out):
    check()
    out=out.resolve()
    out.mkdir(exist_ok=True,parents=True)
    # The CLI writes only aggregates. Preserve the input to its reporting
    # function, after the official worker process has returned all results.
    original=benchmark.build_summary_and_print
    def log(*args,**kw):
        rows=kw['results']
        (out/'native.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in rows))
        return original(*args,**kw)
    benchmark.build_summary_and_print=log
    os.chdir(ROOT)
    return benchmark.main(['--policy','policy.py','--split','holdout','--workers','1',
                           '--json-out',str(out/'native.json')])

if __name__=='__main__':
    raise SystemExit(main(Path(sys.argv[1])))
