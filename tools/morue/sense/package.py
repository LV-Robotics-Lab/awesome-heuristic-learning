#!/usr/bin/env python3
"""Publish the browser and native conformance evidence, with no local absolute paths."""
# SPDX-License-Identifier: GPL-3.0-only
import argparse
import csv
import json
import hashlib
from pathlib import Path
import sys

TOOLS = Path(__file__).resolve().parent
SITE = TOOLS.parents[2] / 'docs/lab/morue/sense'
SENSE = TOOLS / 'upstream/chesssense'
sys.path.insert(0, str(SENSE/'engine'))
from uci import Engine
from build import verify_probe

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def package(work, prefix, report, path):
    data = json.loads((work/prefix).read_text())
    trace, disabled = (json.loads((work/file).read_text()) for file in report)
    assert trace['trace'] and not disabled['trace']
    assert trace['host'] == disabled['host']
    count = len(data['rows'])
    assert count == trace['count'] == disabled['count']
    assert trace['fenSHA'] == data['fenSHA'] == disabled['fenSHA']
    assert data['limits'] == [1,2,3,4,20000]
    for r in (trace,disabled):
        assert not r['mismatches']
        for i,k in enumerate(data['limits'],2):
            stats = r['limits'][str(k)]
            assert stats['matched'] == count
            assert stats['nodes'] == sum(row[i][2] for row in data['rows'])
    if data['positions']=='dev.fen':
        assert count==2000
        assert digest(SENSE / 'referee/openings/dev.fen') == data['fenSHA']
    # Replay actual traced FENs with the unmodified native Eval::trace entry point.
    engine = Engine(str(work/'sense-native'),{'CS_TABLE':str(SITE/'table.bin')})
    try:
        for row in trace['samples']:
            leaf = row['leaf']
            value = engine.raw_eval(leaf['fen'])
            assert value == leaf['raw'], (leaf,value)
            row['nativeRaw'] = value
    finally:
        engine.close()
    with (path/'positions.csv').open('w',newline='') as f:
        writer = csv.writer(f,lineterminator='\n')
        writer.writerow(['id','fen','static_raw',*(f'{key}_{suffix}' for key in data['limits']
                         for suffix in ('move','depth','nodes','kind','score'))])
        for index,(fen,raw,*scores) in enumerate(data['rows'],1):
            writer.writerow([index,fen,raw,*(v for result in scores for v in result)])
    (path/'examples.json').write_text(json.dumps(trace.pop('samples'),indent=2)+'\n')
    trace['traceOffMatches'] = {k:r['matched'] for k,r in disabled['limits'].items()}
    trace['hashes'] = {p.name:digest(p) for p in (path/'positions.csv',path/'examples.json',
                    SITE/'engine.js',SITE/'engine.wasm',SITE/'table.bin',SITE/'source.json',SITE.parent/'table-probe.js')}
    (path/'summary.json').write_text(json.dumps(trace,indent=2)+'\n')
    print(path.name,count,'positions',*[sum(r[k] for r in trace['limits'].values()) for k in
          ['matched','nodes','choices','leaves','tableChecks','root','split','evals','interrupted']])

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('work',type=Path)
    args=parser.parse_args()
    if not __debug__: raise RuntimeError('Enable assertions for verification.')
    verify_probe()
    for ref,ons,offs,dest in [('dev2000.json','chrome-all.json','chrome-off.json','dev'),
                              ('extra-native.json','extra-chrome.json','extra-off.json','controls')]:
        out=TOOLS/dest
        out.mkdir(exist_ok=True)
        package(args.work.resolve(),ref,[ons,offs],out)
