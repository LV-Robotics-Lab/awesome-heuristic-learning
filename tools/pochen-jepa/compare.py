"""Join the three logs by public split, zero-based row, task and exact 64-bit seed."""
from argparse import ArgumentParser
from collections import Counter
import csv
import json
from pathlib import Path
from itertools import combinations

from source import COMMIT, ORDER, SPLITS, HERE, SITE, inputs, sha


def load(file, expected=None):
    result = {}
    for line in file.read_text().splitlines():
        record = json.loads(line)
        key = record["case"]
        if key in result:
            raise ValueError(f"Duplicate {key} in {file}")
        result[key] = record
    if expected is not None:
        assert result.keys() == expected.keys(), file
    return result


def same_trial(a, b):
    common = [k for k in a if k != 'ms']
    return all(a[k] == b[k] for k in common)


def summarize(keys, logs):
    result = dict(n=len(keys))
    for name, log in logs.items():
        rowset = [log[k] for k in keys]
        result[name] = dict(
            passed=sum(r["success"] for r in rowset),
            failures=[k for k in keys if not log[k]["success"]],
            actions=sum(r["steps"] for r in rowset),
            images=sum(sum(r["frames"]) for r in rowset))
    for a, b in combinations(logs, 2):
        pairs = [(logs[a][k], logs[b][k]) for k in keys]
        bits = Counter(str(int(x["success"]))+str(int(y["success"])) for x, y in pairs)
        result[f"{a}_{b}"] = dict(
            outcome={q: bits[q] for q in ("00", "01", "10", "11")},
            disagreements=[k for k in keys if logs[a][k]["success"] != logs[b][k]["success"]],
            equal_action_counts=sum(x["steps"] == y["steps"] for x, y in pairs),
            equal_camera_counts=sum(x["frames"] == y["frames"] for x, y in pairs))
    return result


def sensor_checks(chrome):
    # Compare observed events, without using the evaluator to label RGB.
    branch = {'jepa':384, 'jepa_perturbation':384, 'airpods_insertion':363,
              'cube_turn':379, 'marker_insertion':387}
    report = {}
    for task, line in branch.items():
        rows = [v for v in chrome.values() if v['task']==task]
        assert len(rows) == 600 and all(r['route']==line for r in rows)
        summary = {'line':line, 'trials':len(rows)}
        if line == 384:
            moves = 0 if task == 'jepa' else 2
            assert all(r['shifts']==moves for r in rows)
            summary.update(moves_per_trial=moves,
                           waits_per_trial=dict(sorted(Counter(r['detected'] for r in rows).items())),
                           trials_with_wait=sum(r['detected'] > 0 for r in rows),
                           trials_without_wait=sum(not r['detected'] for r in rows))
        report[task] = summary
    return report


def main():
    ap = ArgumentParser(description=__doc__)
    ap.add_argument("checkout", type=Path)
    ap.add_argument("native", type=Path)
    ap.add_argument("chrome", type=Path)
    ap.add_argument("--audit", required=True, type=Path)
    ap.add_argument("--starts", required=True, type=Path)
    ap.add_argument("--fresh", required=True, type=Path)
    ap.add_argument("--version", required=True, help="Chrome version printed by browser.mjs")
    ap.add_argument("--out", default=HERE, type=Path)
    ap.add_argument("--site", default=SITE, type=Path)
    ns = ap.parse_args()
    ns.out.mkdir(parents=True, exist_ok=True)
    ns.site.mkdir(parents=True, exist_ok=True)
    source = inputs(ns.checkout)
    published = {k:r for k, (_, r) in source.items()}
    native = load(ns.native, source)
    chrome = load(ns.chrome, source)
    logs = dict(author=published, native=native, chrome=chrome)
    for key, (trial, _) in source.items():
        for log in logs.values():
            row = log[key]
            assert row['task'] == trial['task'] and str(row['seed']) == str(trial['seed'])
            assert (type(row["success"]) is bool and len(row["frames"]) == 3 and
                    0 < row["steps"] <= 30000 and 0 < sum(row["frames"]) <= 100)
            assert abs(row["steps"]*.002 - row["seconds"]) < 1e-8
            assert not row.get("error")
        web = chrome[key]
        assert web["first"] and web["startStep"] == 40
        assert web["route"] in [363, 379, 384, 387], key
        assert web["success"] != bool(web["reason"]), key
    starts = load(ns.starts, source)
    initial = json.loads(ns.audit.read_text())
    assert initial.keys() == source.keys()
    assert all(initial[k] == starts[k]['hash'] for k in source)
    fresh = load(ns.fresh)
    assert set(v['task'] for v in fresh.values()) == set(ORDER)
    changed = [k for k,v in fresh.items() if not same_trial(v,chrome[k])]
    if changed:
        raise RuntimeError(f"Fresh-worker discrepancies: {changed}")
    check = {
        'pin':COMMIT, 'browser':ns.version, 'initial_states_verified':len(initial),
        'chrome_visual_decisions':sensor_checks(chrome),
        'fresh_worker_cases':sorted(fresh), 'total':summarize(list(source), logs),
        'split':{}, 'misses':[],
        'sha256':{p:sha((SITE/p).read_bytes()) for p in
                  ['lib.rs.txt','controller.wasm','noise.wasm','files.json']}}
    for split in SPLITS:
        chunk = [k for k in source if k.startswith(split+'-')]
        check['split'][split] = dict(
            overall=summarize(chunk,logs),
            tasks={task:summarize([k for k in chunk if published[k]['task']==task],logs)
                   for task in ORDER})
    with (ns.out/'trials.csv').open('w', newline='') as out:
        writer = csv.writer(out,lineterminator='\n')
        writer.writerow(['split','index','task','seed']+
                         [a+'_'+b for a in logs for b in ('passed','steps','head','left','right')]+
                         ['chrome_task_line','chrome_change_waits','chrome_external_moves','chrome_miss_detail'])
        for key in source:
            case, web = published[key], chrome[key]
            writer.writerow([*key.split('-'),case['task'],case['seed']]+
                [v for rows in logs.values() for v in
                 (int(rows[key]['success']),rows[key]['steps'],*rows[key]['frames'])]+
                 [web['route'],web['detected'],web.get('shifts',''),' | '.join(web['reason'])])
            if not all(v[key]['success'] for v in logs.values()):
                check['misses'].append(dict(case=key,task=case['task'],seed=str(case['seed']),
                    **{a:{f:x for f,x in data[key].items()
                          if f not in ['task','case','ms','seed','regime','first','startStep','samples']}
                       for a,data in logs.items()}))
    (ns.out/'checks.json').write_text(json.dumps(check, ensure_ascii=False, indent=2)+'\n')
    # No outcome is read by the simulation. The view requests this module on
    # the main thread for a retrospective comparison after a run has ended.
    table={a:check['total'][a]['failures'] for a in logs}
    content = '// Generated from all 3,000 rows by tools/pochen-jepa/compare.py.\n'
    content += 'export const misses='+json.dumps(table, indent=2)+';\n'
    (ns.site/'reference.js').write_text(content)
    print(json.dumps(check['total'],indent=2))


if __name__ == '__main__':
    main()
