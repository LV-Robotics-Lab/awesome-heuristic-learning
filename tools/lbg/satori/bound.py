"""Combine the 1,024 launch panel and two independent branch audits."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('panel',type=Path)
p.add_argument('small',type=Path)
p.add_argument('large',type=Path)
p.add_argument('wasm',type=Path)
p.add_argument('output',type=Path)
a = p.parse_args()
fixed = defaultdict(dict)
with a.panel.open() as f:
    for row in csv.DictReader(f):
        seed, version = int(row['seed']), int(row['version'])
        if 0 <= version < 16:
            assert version not in fixed[seed] and row['land'] in ('0','1')
            fixed[seed][version] = int(row['land'])
assert sorted(fixed) == list(range(72000,73024))
assert all(len(row)==16 for row in fixed.values())
possible = {k for k,row in fixed.items() if any(row.values())}
blocked = set(fixed) - possible
small = json.loads(a.small.read_text())['verified']
native = json.loads(a.large.read_text())
wasm = json.loads(a.wasm.read_text())
assert native['complete'] and wasm['status'] == 'exhausted' and wasm['found'] is None
assert native['landed'] == native['timeouts'] == 0
assert all(native[k] == wasm[k] for k in ('seed','nodes','leaves','steps','tree_sha256'))
rescues = {int(k) for k,v in small.items() if 'prefix' in v}
no = {int(k) for k,v in small.items() if 'leaves' in v}
assert not (rescues & no) and len(small) == len(no) + len(rescues)
assert native['seed'] not in no | rescues
no.add(native['seed'])
assert blocked == no | rescues
result = dict(test='LunarLander-v3', first_seed=min(fixed), last_seed=max(fixed),
              criterion='terminal reward +100', menu=list(range(16)),
              fixed_with_hindsight=len(possible), switched_only=sorted(rescues),
              impossible_in_menu=len(no), open=0, maximum=len(possible) + len(rescues),
              negative_leaves=native['leaves']+sum(r.get('leaves',0) for r in small.values()),
              largest_tree=wasm, reset_checks=len(native['samples']))
print(result)
a.output.write_text(json.dumps(result,indent=2)+'\n')
