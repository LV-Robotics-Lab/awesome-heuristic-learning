"""Compare the task verdicts and actions. Durations are host dependent."""
from pathlib import Path
import json
import sys

lab, runs = map(Path, sys.argv[1:])
report = {}
for policy in ('baseline', 'before_compaction', 'frozen'):
    def read(path):
        return [json.loads(row) for row in path.read_text().splitlines()]
    ours = read(runs / f'{policy}.jsonl')
    theirs = read(lab / f'evidence/holdout/{policy}/trials.jsonl')
    pairs = list(zip(ours, theirs, strict=True))
    assert len(pairs) == 96
    assert all(a['spec'] == b['spec'] and a['task'] == b['task'] for a, b in pairs)
    report[policy] = {
        'passed': sum(not a['error'] for a in ours),
        'mine_actions': sum(a['actions'] for a in ours),
        'original_actions': sum(a['actions'] for a in theirs),
        'differences': {field: [a['spec']['seed'] for a, b in pairs if a[field] != b[field]]
                        for field in ('error', 'answer', 'downloads', 'events', 'actions', 'moves')},
    }
print(json.dumps(report, indent=2))
