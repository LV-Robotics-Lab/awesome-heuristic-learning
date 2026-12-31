"""Check the source ledger, compare two live runs, then isolate policy and physics."""
import argparse
from collections import Counter
from contextlib import contextmanager
import csv
import json
from pathlib import Path
import sys
from types import CodeType

import mujoco
import numpy as np
from material import BRIAN, GERALD, SPECS, cases, checked, environment, sha, split, unpack

LEDGERS = {
    'brian-orig':'f7c82f01dd4830ddeb1b9d1501613aa5691b5050307ddffafc7c94ef1735cefa',
    'small-orig':'86efbb95f218a43f6d1e750b3fe9e7d2ce4fbb7fca1b0d3af715fac33f003dc7',
    'robust-orig':'8eae7c24c61ed933e9f3a77969225e1636a786c3f15979699ec4fb33d8f2b345',
    'robust-wide':'ad6d04c1515ae806a8dec3936bc4d0b3902e72ecd0decc920d5b1e1aea08fb9d',
    'robust-plus':'f6f028e03ff5ef235d3374e3e3b058133eac8f3038d38098ee36dc7c4f99a2c6',
}


def ledger(source):
    root = source/'results/five'
    runs, stats = {}, {}
    for tag, digest in LEDGERS.items():
        group = tag.split('-')[1]
        rows = json.loads((root/f'{group}.plan').read_bytes())['rows']
        data = list(map(json.loads, checked(root/f'{tag}.jsonl', digest).splitlines()))
        assert len(rows) == len(data) == 2500
        assert len(set(x['seed'] for x in rows)) == 2500
        assert all((x['task'], x['seed']) == (y['task'], y['seed']) for x, y in zip(rows, data))
        official = json.loads((root/f'{tag}.json').read_bytes())
        for task, info in official['tasks'].items():
            subset = [x for x in data if x['task'] == task]
            assert len(subset) == info['n'] == 500
            assert sum(x['success'] for x in subset) == info['successes']
        runs[tag] = data
        stats[tag] = {'n':len(data), 'successes':sum(x['success'] for x in data),
                      'miss_rows':[i for i, x in enumerate(data) if not x['success']], 'sha256':digest}
    return runs, stats


@contextmanager
def traced_policy(source, name):
    """Count actual call stacks independently in the native Python interpreter."""
    code = compile(unpack(source, name)[1], '/program.py', 'exec')
    ns = {'__name__': 'program'}
    exec(code, ns)
    events, labels = Counter(), {}
    mon = sys.monitoring
    tool = mon.PROFILER_ID

    def enter(node, offset):
        stack = []
        frame = sys._getframe(1)
        while frame and frame.f_code in labels:
            stack.append(labels[frame.f_code])
            frame = frame.f_back
        events[' › '.join(reversed(stack))] += 1

    def watch(node):
        for sub in node.co_consts:
            if not isinstance(sub, CodeType):
                continue
            key = sub.co_name
            if key.startswith('<'):
                key = key[1:-1]+'@'+str(sub.co_firstlineno)
            labels[sub] = key
            mon.set_local_events(tool, sub, mon.events.PY_START | mon.events.PY_RESUME)
            watch(sub)

    mon.use_tool_id(tool, 'Gerald comparison')
    mon.register_callback(tool, mon.events.PY_START, enter)
    mon.register_callback(tool, mon.events.PY_RESUME, enter)
    watch(code)
    try:
        yield ns['policy'](), events
    finally:
        for node in labels:
            mon.set_local_events(tool, node, 0)
        mon.register_callback(tool, mon.events.PY_START, None)
        mon.register_callback(tool, mon.events.PY_RESUME, None)
        mon.free_tool_id(tool)


def pixel_match(web, native, local, rgb):
    comparable = [(a, b) for a, b in zip(enumerate(web['schedule']), enumerate(local['schedule'])) if a[1]==b[1]]
    if not comparable:
        return dict(same_frame_schedule=False, paired_images=0, identical_images=0, first_mae=None, mean_mae=None)
    ref = native['rgb']
    diffs = [np.abs(rgb[i].astype(np.int16)-ref[j]).mean() for (i, _), (j, _) in comparable]
    return dict(same_frame_schedule=web['schedule']==local['schedule'], paired_images=len(diffs),
                identical_images=sum(float(x)==0 for x in diffs),
                first_mae=round(float(diffs[0]), 6), mean_mae=round(float(np.mean(diffs)), 6))


def difference(a, b):
    n = min(len(a), len(b))
    return float(np.abs(a[:n]-b[:n]).max()) if n else 0.


def match_program(root, web, rgb, targets, source_lines):
    """Only a validation fixture. No stored frames or commands enter either live rollout."""
    actions, lines, schedule = [], [], []
    reply = None
    with traced_policy(root, web['revision']) as (g, counts):
        while True:
            try:
                request = g.send(reply)
            except StopIteration:
                break
            frame = g
            while hasattr(frame.gi_yieldfrom, 'gi_frame'):
                frame = frame.gi_yieldfrom
            lines.append(frame.gi_frame.f_lineno)
            if type(request) is int and request in (0, 1, 2):
                if len(schedule) >= len(rgb):
                    raise ValueError('Unexpected camera request')
                schedule.append([request, len(actions)])
                reply = rgb[len(schedule)-1]
            else:
                if len(actions)>=30000:
                    break
                actions.append(request.copy())
                reply = None
    tag = 'tick › policy.send › '
    actual = {k[len(tag):]:v for k, v in web['calls'].items() if k.startswith(tag)}
    mismatch = sum(abs(counts.get(k,0)-actual.get(k,0)) for k in counts.keys() | actual.keys())
    return dict(fixed_rgb_actions=len(actions), fixed_rgb_max_abs=difference(np.asarray(actions), targets),
                fixed_rgb_schedule=schedule==web['schedule'], fixed_rgb_lines=len(lines),
                fixed_rgb_exact_lines=np.array_equal(lines, source_lines),
                fixed_rgb_calls=sum(counts.values()), fixed_rgb_call_count_delta=mismatch)


def match_physics(scene, row, web, targets, samples):
    """Compare source dynamics under the same commands, with the same intervention logic."""
    env = scene.Scene(row)
    for field, values in web['starts'].items():
        group = env.d if field in ['qpos', 'ctrl', 'mocap_pos', 'mocap_quat'] else env.m
        a = np.asarray(getattr(group, field)).reshape(-1)
        if not np.array_equal(a, values):
            raise ValueError(f'Initial {field} differs for {web["layout"]} by {difference(a, np.array(values))}')
    snapshots = []
    for n, x in enumerate(targets, 1):
        env.step(x)
        if n%20==0:
            snapshots.append(env.d.qpos.copy())
    verdict = env.score()
    state = np.asarray(snapshots)
    assert state.shape==samples.shape
    return dict(initial_arrays=len(web['starts']), physics_samples=len(snapshots),
                fixed_action_qpos_max_abs=difference(state,samples),
                fixed_action_arm_max_abs=difference(state[:,:16],samples[:,:16]),
                fixed_action_qpos_exact=int((state==samples).all(axis=1).sum()),
                fixed_action_verdict=bool(verdict['success']))


def measure(args, scene, layout, row, span, revision, ledger_data):
    key = f'{layout}-{revision}'
    plan, index = split(layout)
    report = ledger_data.get(revision+'-'+plan)
    release = report[index] if report else {}
    local = json.loads((args.native/(key+'.json')).read_bytes())
    web = json.loads((args.chrome/(key+'.json')).read_bytes())
    assert web['seed']==local['seed']==str(row['seed'])
    assert web['task']==local['task']==row['task']
    assert web['bytes']==SPECS[revision][2]
    result, native = web['result'], local['verdict']
    def array(ext, dtype):
        return np.fromfile(args.chrome/(key+'.'+ext), dtype=dtype)
    rgb = array('rgb', 'u1').reshape(-1,240,320,3)
    controls = array('ctrl', '<f8').reshape(-1,14)
    states = array('qpos', '<f8').reshape(-1,web['nq'])
    lines = array('lines', '<i2')
    assert len(rgb)==sum(result['frames'])
    assert len(controls)==result['steps']
    vals = dict(task=row['task'], layout=layout, range=plan, index=index, seed=str(row['seed']), revision=revision,
                published=release.get('success'), native=native['success'], chrome=result['success'],
                published_steps=release.get('steps'), native_steps=native.get('steps'), chrome_steps=result['steps'],
                native_images=len(local['schedule']), chrome_images=len(rgb), branch=web['branch']['name'],
                branch_line=web['branch']['line'], call_paths=web['paths'], events=sum(web['counts'].values()),
                reset_events=240, shifted=result.get('shifts'), policy_bytes=SPECS[revision][0], unpacked_bytes=web['bytes'])
    with np.load(args.native/(key+'.npz')) as raw:
        assert local['rgb_sha']==[sha(im.tobytes()) for im in raw['rgb']]
        assert len(raw['ctrl'])==native.get('steps',len(raw['ctrl']))
        vals.update(pixel_match(web, raw, local, rgb))
        vals.update(live_target_max_abs=difference(raw['ctrl'],controls),
                    live_qpos_max_abs=difference(raw['qpos'],states))
    vals.update(match_program(args.gerald, web, rgb, controls, lines))
    scene.ANGLE, scene.EXTRA = span
    vals.update(match_physics(scene, row, web, controls, states))
    if vals['fixed_rgb_actions'] != len(controls) or not vals['fixed_rgb_schedule']:
        raise ValueError('Different control or image sequence under the same RGB inputs')
    if not vals['fixed_rgb_exact_lines'] or vals['fixed_rgb_call_count_delta']:
        raise ValueError('Different Python execution trace under the same RGB inputs')
    if not np.isfinite(vals['fixed_rgb_max_abs']) or vals['fixed_rgb_max_abs']>1e-10:
        raise ValueError('Different actuator values under the same RGB inputs')
    return vals, web['browser']


def summarize(records):
    def total(field):
        return sum(int(x[field]) for x in records)
    def group(r):
        return f'{r["revision"]}-{r["range"]}'
    def name(r):
        return f'{r["layout"]}-{r["revision"]}'
    def delta(a, b):
        return [name(r) for r in records if r[a] is not None and r[a]!=r[b]]

    groups = {}
    for k in sorted(set(map(group, records))):
        rows = [r for r in records if group(r)==k]
        groups[k] = dict(n=len(rows), native=sum(r["native"] for r in rows), chrome=sum(r["chrome"] for r in rows))
    images = total("paired_images")
    error = sum((r["mean_mae"] or 0)*r["paired_images"] for r in records)
    return dict(
        independent=dict(
            groups=groups, reportable=sum(r['published'] is not None for r in records),
            native_vs_release=delta("published","native"), chrome_vs_release=delta("published","chrome"),
            native_vs_chrome=delta("native","chrome"), step_count_differences=len(delta("native_steps","chrome_steps")),
            native_steps=total("native_steps"), chrome_steps=total("chrome_steps"),
            native_images=total("native_images"), chrome_images=total("chrome_images"),
            same_schedule=total("same_frame_schedule"), same_index_camera_step=images,
            identical_images=total("identical_images"), paired_mae=round(error/images,6) if images else None,
            ui_events=total("events"), repeated_after_reset=total("reset_events")),
        same_rgb=dict(
            controls=total("fixed_rgb_actions"), max_abs=max(r["fixed_rgb_max_abs"] for r in records),
            equal_camera_schedules=total("fixed_rgb_schedule"), source_yields=total("fixed_rgb_lines"),
            equal_source_sequences=total("fixed_rgb_exact_lines"),
            starts_and_resumes=total("fixed_rgb_calls"), call_count_delta=total("fixed_rgb_call_count_delta")),
        same_controls=dict(
            exact_initial_arrays=total("initial_arrays"), stride=20, sampled_qpos=total("physics_samples"),
            max_abs_arm_qpos=max(r["fixed_action_arm_max_abs"] for r in records),
            max_abs_qpos=max(r["fixed_action_qpos_max_abs"] for r in records),
            verdict_mismatches=delta("fixed_action_verdict","chrome")))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for n in ('brian','gerald','native','chrome','out'):
        p.add_argument(n,type=Path)
    p.add_argument('--only')
    args = p.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    runs, stats = ledger(args.gerald)
    records = []
    with environment(args.brian, args.gerald) as scene:
        for layout, row, span in cases(args.gerald):
            if args.only and str(layout) not in args.only.split(','):
                continue
            for rev in SPECS:
                x, browser = measure(args,scene,layout,row,span,rev,runs)
                records.append(x)
                print(layout,rev,x['chrome'],x['fixed_rgb_max_abs'],x['fixed_rgb_call_count_delta'],
                      x['fixed_action_qpos_max_abs'],x['fixed_action_verdict'],flush=True)
    if not records:
        p.error('No matching featured trial')
    with (args.out/'results.csv').open('w',newline='') as out:
        w=csv.DictWriter(out,fieldnames=records[0].keys(),lineterminator='\n')
        w.writeheader()
        w.writerows(records)
    detail = dict(policy=GERALD, simulator=BRIAN, browser=browser,
                 python=sys.version.split()[0], numpy=np.__version__, mujoco=mujoco.__version__,
                 archive=stats, matched_trials=len(records), **summarize(records))
    (args.out/'checks.json').write_text(json.dumps(detail,indent=2)+'\n')


if __name__=='__main__':
    main()
