"""Run the original pytest functions and compare the browser adapter on native Python."""
from hashlib import sha256
from importlib import import_module
import json
import sys
from pathlib import Path

root=Path(__file__).resolve().parents[2]/'docs/lab/ruhl'
source=Path(sys.argv[1]).resolve()/'XPolicyLab'/'policy'
pins=json.loads((root/'pins.json').read_bytes())
for name,pin in pins['files'].items():
    content=(source/'RUHL'/name).read_bytes()
    assert len(content)==pin['bytes'] and sha256(content).hexdigest()==pin['sha256'],name
sys.path[:0]=[str(root),str(source),str(source.parents[1])]
import observe
# These are the original decorated functions, directly imported from the checkout.
r36=import_module('RUHL.test_r36_conveyor')
w5=import_module('RUHL.test_w5_dynmem')
summary={'version':json.loads(observe.version()),'cases':[]}
for kind in ('phone','display','cup','handle','clear','contrast','dish','lift'):
    for direction in (1,-1):
        fn,args=observe.testcase(kind,direction)
        original=getattr(w5 if kind in ('contrast','dish') else r36,fn.__name__)
        original(*args)
        def collect(source):
            events=[]
            observe.compute(kind,direction,lambda x:events.append(x) or True,source)
            assert events[-1]['last']
            return events
        actual=collect(original)
        adapted=collect(None)
        assert adapted==actual,(kind,direction,'native fixture mismatch')
        entry={'kind':kind,'direction':direction,'stops':len(actual)}
        if '--pipe' in sys.argv:entry['events']=actual
        summary['cases'].append(entry)
print(json.dumps(summary,separators=(',',':'),allow_nan=False))
