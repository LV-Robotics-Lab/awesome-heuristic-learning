"""Snapshot the native example twice, holding code and inputs fixed."""
import argparse
import hashlib
import json
from pathlib import Path
import os
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
lab = here.parents[1] / 'docs/lab/code-general-tracking'
pins = json.loads((lab/'pins.js').read_text().split('export const pins=')[1].rstrip(';\n'))


def snapshot(root, target, strict):
    if strict:
        subprocess.run(['gcc','-O3','-fno-fast-math','-ffp-contract=off','-std=gnu11',
                        '-Wno-misleading-indentation','-shared','-fPIC','-o',str(root/'g1_tracker/libg1.so'),
                        str(root/'g1_tracker/g1body.c'),'-lm'],check=True)
    script = root/'scripts/example.py'
    ns = dict(__file__=str(script),example_text=script.read_text())
    exec((lab/'trace.py.txt').read_text(),ns)
    exec((here/'probe.py').read_text(),ns)
    target.write_text(json.dumps(ns['payload'],allow_nan=False))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('source',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--mode',choices=['native','strict'])
    args = ap.parse_args()
    if args.mode:
        snapshot(args.source,args.out,args.mode=='strict')
    else:
        args.out.mkdir(exist_ok=True,parents=True)
        for mode in ('native','strict'):
            with tempfile.TemporaryDirectory() as tmp:
                for file, (length, sha) in pins.items():
                    data = (args.source/file).read_bytes()
                    assert length == len(data) and hashlib.sha256(data).hexdigest() == sha, file
                    path = Path(tmp)/file
                    path.parent.mkdir(parents=True,exist_ok=True)
                    path.write_bytes(data)
                subprocess.run([sys.executable, __file__, tmp, args.out/(mode+'.json'),'--mode',mode],
                               check=True,env={**os.environ,'OMP_NUM_THREADS':'1','OPENBLAS_NUM_THREADS':'1',
                                               'VECLIB_MAXIMUM_THREADS':'1','MKL_NUM_THREADS':'1'})
