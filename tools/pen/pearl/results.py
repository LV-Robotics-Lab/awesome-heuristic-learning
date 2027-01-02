"""Validate the native and Chrome runs, including per-release discrepancies."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
from collections import defaultdict

folder = Path(__file__).resolve().parent


def report(out, backend):
    lines = (out / (backend+'-rollouts.jsonl')).read_text().splitlines()
    rows = [json.loads(r) for r in lines]
    native = [json.loads(r) for r in (out/'native.jsonl').read_text().splitlines()]
    meta = json.loads((out / (backend+'-meta.json')).read_text())
    plans = json.loads((out/'commands.json').read_text())
    key = lambda r: (r['seed'], r['src'], r['arm'], r['thick'])
    ref = {key(r): r for r in native}
    assert len({key(r) for r in rows}) == len(rows) == len(ref) == 320
    assert len(plans) == 160
    assert {r['count'] for r in rows} == {3000}
    assert {r['accelerated'] for r in rows} == {meta['accelerated']}
    groups = defaultdict(list)
    for r in rows:
        target = ref[key(r)]
        token = f"{r['seed']}/{r['src']}/{r['arm']}"
        assert r['sha256'] == plans[token]['sha256']
        assert r['nativePass'] == target['nativePass'] and r['nativeTurns'] == target['nativeTurns']
        assert r['sourcePass'] == target['passed'] and r['sourceTurns'] == target['turns']
        r['absError'] = abs(r['nativeTurns']-r['turns'])
        groups[r['src']+'/'+r['arm']].append(r)
    csvfile = folder / (backend+'.csv')
    with csvfile.open('w', newline='') as f:
        fields = ['src','arm','thick','seed','shift','frames','eyeError','sha256','touched','floorAt',
                  'sourcePass','nativePass','passed','sourceTurns','nativeTurns','turns','absError']
        writer = csv.DictWriter(f,fields,lineterminator='\n',extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)
    maximum = max(rows, key=lambda r:r['absError'])
    return {
        **meta, 'releasesPerDiameter':16, 'trials':len(rows), 'controlTicks':3000*len(rows),
        'physicsSteps':12000*len(rows), 'planHashesMatched':len(plans),
        'planRowsVerified':sum(p['intro']+p['loop'] for p in plans.values()),
        'eyeMaxAbs':max(r['eyeError'] for r in rows),
        'passAgreesWithSource':sum(r['passed']==r['sourcePass'] for r in rows),
        'passAgreesWithNative':sum(r['passed']==r['nativePass'] for r in rows),
        'turnDifferenceAbove1e-6':sum(r['absError']>1e-6 for r in rows),
        'largestDifference':{k:maximum[k] for k in ('src','arm','thick','seed','nativeTurns','turns','absError')},
        'passes':{k:{'native':sum(r['nativePass'] for r in v),'chrome':sum(r['passed'] for r in v)}
                  for k,v in groups.items()},
        'csv':csvfile.name,'sha256':hashlib.sha256(csvfile.read_bytes()).hexdigest()
    }


if __name__ == '__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('backends',nargs='+',choices=['auto','scalar'])
    args=ap.parse_args()
    results={'upstream':'chenyiyiagnes-bit/PEARL','commit':'e1103cdbca2a054931ccd6a3604e9e424e7bfb2c',
             'native':'CPython 3.12, NumPy 2.2.6, MuJoCo 3.15.0',
             'results':{backend:report(args.out,backend) for backend in args.backends}}
    (folder/'verified.json').write_text(json.dumps(results,indent=2)+'\n')
