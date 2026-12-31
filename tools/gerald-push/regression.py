"""Check the original Shuai policy against its pre-existing Chrome report."""
import csv
import hashlib
import json
import os
import sys
from pathlib import Path

base = Path(__file__).resolve().parents[1] / 'kori/browser.csv'
baseline = Path(os.environ.get('KORI_CSV', base))
with baseline.open() as file:
    old = {(r['task'], r['condition'], int(r['layout'])): r for r in csv.DictReader(file)
           if r['condition'] in ('clean', 'mild', 'strong')}
assert len(old) == 960
new = {}
for line in Path(sys.argv[1]).read_text().splitlines():
    row = json.loads(line)
    key = row['task'], row['condition'], row['layout']
    assert key not in new
    new[key] = row
layouts = sorted({k[2] for k in new})
assert layouts and new.keys() == {k for k in old if k[2] in layouts}
checks = {'commands': 'chrome_command_sha256', 'steps': 'chrome_commands',
          'final10': 'chrome_final10', 'verdict': 'chrome_success'}
matches = {k: 0 for k in checks}
mismatches = []
for key, row in new.items():
    observed = [row['hash'], row['steps'], row['final10'], int(row['ok'])]
    for (name, column), value in zip(checks.items(), observed, strict=True):
        if str(value) == old[key][column]:
            matches[name] += 1
        else:
            mismatches.append([*key, name])
print(json.dumps(dict(previous_sha256=hashlib.sha256(baseline.read_bytes()).hexdigest(),
                      layouts=layouts, trials=len(new), matches=matches, mismatches=mismatches), indent=2))
if mismatches:
    sys.exit('Shuai regression mismatch')
