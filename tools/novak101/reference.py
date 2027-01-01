"""An inspection-only comparison table. Nothing here is consumed by the solver."""
from pathlib import Path
import sys
import json

records = json.loads(Path(sys.argv[1]).read_text())['runs']
out = {}
for key, record in records.items():
    value = record['out']
    layout, geom, policy = key.split('-')
    out.setdefault(layout, {})[geom+'-'+policy] = {
        'pass': value['passed'], 'height': value['peak'],
        'minMargin': min(value['margin']), 'contactFrames': record['both'],
        'published': record.get('matches') is True,
    }
assert len(out) == 45 and all(len(d) == 4 for d in out.values())
Path(sys.argv[2]).write_text(json.dumps(out, separators=(',', ':'))+'\n')
