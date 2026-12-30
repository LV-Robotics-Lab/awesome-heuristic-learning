"""Validate the complete 15-case comparison and write the evidence file."""
import json
import sys
from pathlib import Path

rows = [json.loads(line) for file in sys.argv[1:] for line in Path(file).read_text().splitlines()]
order = {'tracking': 0, 'jepa': 1, 'marker': 2, 'cube': 3}
groups = {'standard': 0, 'shifted': 1, 'intact': 2}
rows.sort(key=lambda r: (order[r['task']], groups[r['group']], r['revision']))
assert len(rows) == len({(r['task'], r['seed'], r['revision']) for r in rows}) == 15
assert sum(r['published'] is not None for r in rows) == 12
for r in rows:
    n, c = r['native'], r['chrome']
    assert n['verdict'] == c['verdict']
    if r['published'] is not None:
        assert n['verdict'] == r['published']
    assert n['steps'] == c['steps']
    assert not n['error'] and not c['error']
    assert n['events']['act'] <= n['steps']
    if r['task'] == 'tracking':
        assert [v[:2] for v in n['cycles']] == [v[:2] for v in c['cycles']]
    if r['revision'] == 'scheduled':
        assert n['events'] == c['events']
        assert n['line_sha256'] == c['line_sha256']


def matches(key):
    return sum(r['native'][key] == r['chrome'][key] for r in rows)


def count(key):
    return sum(r['chrome'][key] for r in rows)


def changes():
    for r in rows:
        for a, b in zip(r['native']['triggers_s'], r['chrome']['triggers_s'], strict=True):
            yield abs(a-b)


stats = dict(cases=len(rows), from_author=12, extra_comparisons=3,
             matched_verdicts=matches('verdict'), matched_durations=matches('steps'),
             equal_python_lines=matches('line_sha256'), equal_rgb_times=matches('rgb_centiseconds_sha256'),
             equal_controls=matches('controls_sha256'), equal_final_metrics=matches('end'),
             max_trigger_shift_s=round(max(changes()), 2), chrome_steps=count('steps'),
             chrome_line_visits=count('line_visits'), chrome_observations=count('rgb_count'),
             chrome_suspensions=count('suspensions'), native_equal_actions=sum(r['native']['events']['act'] for r in rows))
print(json.dumps({'summary': stats, 'cases': rows}, indent=2, ensure_ascii=False))
