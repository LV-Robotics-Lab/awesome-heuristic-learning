"""Verify the two runners and report paired differences from the author."""
import argparse
import csv
import json
import math
import sys
from source import read
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('src', type=Path)
parser.add_argument('native', type=Path)
parser.add_argument('wasm', type=Path)
args = parser.parse_args()
data = read(args.src)
author = json.loads(data['records/long.json'])
native = json.loads(args.native.read_text())
wasm = json.loads(args.wasm.read_text())
writer = csv.writer(sys.stdout,lineterminator='\n')
fields = 'x y tilt_deg lateral contact status halt_s overshoot speed'.split()
writer.writerow(['course','seed','reported_pass','native_pass','wasm_pass','rays','within_tolerance']+
                [p+'_'+k for p in ['reported','native','wasm'] for k in fields])
for report,n,w in zip(author,native,wasm,strict=True):
    c = report['case']
    assert n[:2] == w[:2] == [c['kind'],c['seed']]
    assert n[3] == w[3], n[:2]
    assert all(map(math.isfinite,w[2]))
    scans = sum(i*.002 < c['blind'] for i in range(0,(c['deadline']+1)*500,50))
    assert w[4] == (107*16+1)*scans
    close = all(abs(x-y)<=1e-7+1e-6*abs(x) for x,y in zip(n[2],w[2],strict=True))
    writer.writerow([*n[:2],int(report['passed']),int(n[3]),int(w[3]),w[4],int(close)]+
                    [report['result'][k] for k in fields]+n[2]+w[2])
