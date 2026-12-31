"""Reduce the paired intervention test to numeric evidence. No images or motions."""
import csv
import json
from pathlib import Path
import sys

rows = [json.loads(x) for x in Path(sys.argv[1]).read_text().splitlines()]
assert len(rows) == 80 and all(r['ok'] for r in rows)
assert len({(r['task'], r['index'], r['actor']) for r in rows}) == len(rows)
assert all(r['authorHash'] == r['nativeHash'] for r in rows)
assert sum(not r['nativeOK'] for r in rows) == 15
assert not any(not r['browserOK'] and r['actor'] == 'hl' for r in rows)
header = ('task', 'index', 'actor', 'authorOK', 'nativeOK', 'browserOK', 'authorTime', 'nativeTime', 'browserTime',
          'motor', 'n', 'mm', 'rad', 'ops', 'top', 'identicalTop', 'wrist', 'identicalWrist', 'samples',
          'equalVotes', 'equalMasks', 'search', 'adjusted', 'retries', 'decisions', 'correctDecisions',
          'equalErrors', 'equalGrasp', 'traceOK', 'exactAuthor', 'nativeHash')
with Path(sys.argv[2]).open('w', newline='') as f:
    w = csv.writer(f, lineterminator='\n')
    w.writerow([dict(mm='max_position_or_gap_delta_mm', rad='max_yaw_delta_rad', n='commands').get(k, k)
                for k in header] + ['topChannelDiffs', 'wristChannelDiffs', 'maxChannelDelta', 'errors'])
    for row in rows:
        changes = row['changes']
        w.writerow([row[k] for k in header] +
                   [sum(c['channels'] for c in changes if (c['name'] == 'top') == top) for top in [True, False]] +
                   [max((c['worst'] for c in changes), default=0), ' / '.join(row['errors'])])
for k in ('top', 'identicalTop', 'wrist', 'identicalWrist', 'samples', 'n', 'motor', 'ops', 'decisions', 'search'):
    print(k, sum(r[k] for r in rows))
print('maximum command errors in mm and rad', max(r['mm'] for r in rows), max(r['rad'] for r in rows))
for top in [True, False]:
    changes = [c for r in rows for c in r['changes'] if (c['name'] == 'top') == top]
    print('top' if top else 'wrist', 'changed images / channels / max byte delta',
          len(changes), sum(c['channels'] for c in changes), max((c['worst'] for c in changes), default=0))
