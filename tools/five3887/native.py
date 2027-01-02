"""Compare the published and WebAssembly scores to the standalone interpreter."""
import argparse
import json
from pathlib import Path
import platform
from prepare import verify

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source',type=Path)
args=parser.parse_args()
_,records,_=verify(args.source.resolve())
import bench
checks=json.loads(Path(__file__).with_name('checks.json').read_text())
print(platform.python_version())
for r in checks['trials']:
    seed=r['seed']
    ref=records[seed]
    actual=bench.evaluate((ref['task'],ref['mm'],seed))
    assert ref==actual, (actual,ref)
    assert actual['passed']==r['result']['passed'] and actual['seconds']==r['result']['seconds']
    print(seed,'pass',actual['seconds'])
