"""Independently validate the stored browser results without a browser."""
from hashlib import sha256
from pathlib import Path
import json
import sys
from data import lab,root
from native import run

work=Path(sys.argv[1]).resolve()
work.mkdir(parents=True,exist_ok=True)
proof=json.loads((root/'verified.json').read_text())
for name,pin in proof['pins'].items():assert sha256((lab/name).read_bytes()).hexdigest()==pin
cases=[dict(task='cut' if entry[0].startswith('G') else 'cover',id=entry[0],seed=entry[1],mode=entry[2],threshold=entry[7]) for entry in proof['cases']]
(work/'browser.json').write_text(json.dumps({'rows':cases}))
run(work,True)
rows=json.loads((work/'fixed.json').read_text())
data=sorted(((r['task'],r['id'],r['mode'],r['seed']),r['metrics'],r['solution']) for r in rows)
assert sha256(json.dumps(data).encode()).hexdigest()==proof['aligned_sha256']
print(len(data),'ordered solutions and counters match the archived browser run')
