"""Run both original NumPy programs on 10,000 images and every translated view."""
import argparse
import csv
import gzip
import hashlib
import json
import os
from pathlib import Path
from types import ModuleType

for key in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[key] = '1'
import numpy as np

def checked(blob, expected):
    if hashlib.sha256(blob).hexdigest() != expected:
        raise ValueError(f'Expected SHA-256 {expected}')
    return blob

def readidx(path, skip, expected):
    raw = path.read_bytes()
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)[skip:]
    return np.frombuffer(checked(raw, expected), np.uint8)

def verify(args):
    lab = Path(__file__).resolve().parents[2] / 'docs/lab/kori-digits'
    center = ModuleType('center')
    exec(checked((lab/'center.py').read_bytes(), '7f4c6c1af94defc77ec96daf857891a0c578c2fc0a7855ff51e3c553a48f027c'), vars(center))
    images = readidx(args.images,16,'6d87418db22cc8025d05968bec9bd5c3932904b23485740db143a061a2c9d161').reshape(-1,28,28).astype(float)
    labels = readidx(args.labels,8,'ddeff807876a9661a1110d45c266c86239a3a1b7d37da0c3716a7a683c852ff5')
    line = next(x for x in args.programs.read_text().splitlines() if x.startswith('window.sweet = '))
    records = json.loads(line[line.index('{'):line.rindex('}')+1])['records']
    flags = checked(args.hits.read_bytes(), '8decf9c15cd9a76414f3ca53152649d2efe45a1c039798103ac05d9b6fdb192a')
    reference = list(csv.DictReader(flags.decode().splitlines()))
    report = {}
    hist = {}
    for record, digest in zip(records, [
        'fc5c9c26a0b8a3070219a59473ef96804cbcdb145dfe48d835455f2bad2e5b39',
        '22345f8d748d5aeabf18893c5cd561295b8d480273e78e7b5d595b988540937a'
    ]):
        program = checked(bytes(x[1] for x in record), digest)
        size = len(program)
        ns = {}
        code = compile(program, f'{size}.py', 'exec')
        panel = [row for row in reference if int(row['bytes']) == size]
        assert [int(r['index']) for r in panel] == list(range(10000))
        direct, aligned = [], []
        cells = {}
        for side, dy, dx in [('original',0,0),('up',-2,0),('down',2,0),('left',0,-2),('right',0,2)]:
            shifted = center.move(images,dy,dx)
            for k, batch in enumerate([shifted,center.center(shifted)]):
                key = side + str(k)
                pred = np.empty(len(labels), np.uint8)
                for i, image in enumerate(batch):
                    ns['X'] = image
                    exec(code, ns)
                    pred[i] = ns['p']
                ok = pred == labels
                if side != 'original':
                    (aligned if k else direct).append(ok)
                hist[(size,key)] = pred
                wanted = np.array([int(row[key]) for row in panel], bool)
                cells[key] = dict(correct=int(ok.sum()), different=np.flatnonzero(ok!=wanted).tolist(),
                                  labelSHA256=hashlib.sha256(pred.tobytes()).hexdigest())
        a,b = np.all(direct,axis=0),np.all(aligned,axis=0)
        report[size] = dict(programSHA256=digest, views=cells, directAll=int(a.sum()), centeredAll=int(b.sum()),
                            recovered=int((~a&b).sum()),lost=int((a&~b).sum()))
    return report,hist

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    for name in ['images','labels','programs','hits']:
        p.add_argument(name,type=Path)
    p.add_argument('--write',action='store_true')
    args = p.parse_args()
    report,_ = verify(args)
    if args.write:
        print(json.dumps(report,indent=2))
    else:
        assert json.loads(json.dumps(report)) == json.loads(Path(__file__).with_name('verified.json').read_text())
        print('All correctness bits and prediction hashes matched the saved verification.')
