"""Repeat every Gerald appearance trial on which at least one verdict differed."""
import argparse
import csv
import gzip
import json
import platform
import sys
import warnings
from pathlib import Path

from material import sha
from looks import (REV, appearance, environment, load_archive, load_programs,
                   make_paint, mj, np, tasks, trial)


def load(path):
    return json.loads(path.read_bytes())


def disagreements(path, source):
    plans, archive = load_archive(source)
    meta = load(path / 'plan.json')
    assert meta['rev'] == REV and meta['suite'] == 'full'
    assert meta['native'] == [platform.python_version(), np.__version__,
                              mj.__version__, platform.system(), platform.machine()]
    selected = []
    for job, (plan, i, rev, surface) in zip(meta['jobs'], tasks('full'), strict=True):
        row, w = plans[plan][i]
        _, entry = archive[plan, i, rev]
        key = f'{plan}-{i}-{rev}-{surface}'
        assert job == dict(id=key, layout=f'{plan}-{i}', revision=rev, surface=surface,
                           task=row['task'], seed=str(row['seed']), look=appearance(w, surface),
                           published=entry['ok'], recorded=entry['steps'])
        native = load(path / (key + '.native.json'))
        chrome = load(path / (key + '.chrome.json'))
        assert native['case'] == job
        assert all(chrome[k] == job[k] for k in ('seed', 'layout', 'revision', 'task'))
        if not entry['ok'] == native['ok'] == chrome['ok']:
            selected.append(job)
    return plans, dict(meta, jobs=selected, detail=True, suite='different')


# First source lines reached inside each task branch in these two pinned payloads.
FORKS = {'masked': (88, 118, 175, 189), 'adapt': (96, 127, 184, 198)}
NAMES = ('earbud', 'cube', 'markers', 'letters')


def observed_trial(scene, program, job, row, paint, path):
    """Read CPython events without modifying the checked functions."""
    branch, score = {}, {}
    lines = FORKS[job['revision']]

    def visit(code, line):
        if not branch and line in lines:
            branch.update(line=line, name=NAMES[lines.index(line)])
        return monitor.DISABLE

    def scored(code, offset, result):
        frame = sys._getframe(1)
        assert frame.f_code is code
        values = frame.f_locals
        score.update(result, clear=bool(values['clear']), target=bool(values['ok']),
                     warnings=bool(values['d'].warning.number.any()))

    monitor = sys.monitoring
    token = monitor.PROFILER_ID
    monitor.use_tool_id(token, 'gerald-diagnostics')
    a, b = program['policy'].__code__, scene.Scene.score.__code__
    try:
        monitor.register_callback(token, monitor.events.LINE, visit)
        monitor.register_callback(token, monitor.events.PY_RETURN, scored)
        monitor.set_local_events(token, a, monitor.events.LINE)
        monitor.set_local_events(token, b, monitor.events.PY_RETURN)
        # DISABLE applies to one instruction. Re-enable for each independent run.
        monitor.restart_events()
        result = trial(scene, program, job, row, paint, path, True)
        result.update(branch=branch or None, score=score or None)
        assert bool(score) == (not result['err'])
        return result
    finally:
        for fn in (a, b):
            monitor.set_local_events(token, fn, 0)
        for event in (monitor.events.LINE, monitor.events.PY_RETURN):
            monitor.register_callback(token, event, None)
        monitor.free_tool_id(token)


def repeat(args, plans, meta):
    path = args.scratch
    path.mkdir(parents=True, exist_ok=True)
    file = path / 'plan.json'
    if file.exists() and load(file) != meta:
        raise ValueError('Use a clean directory for a new set of verdicts')
    file.write_text(json.dumps(meta, indent=2) + '\n')
    programs = load_programs(args.source)
    paint = make_paint(args.source)
    with environment(args.brian, args.source) as scene:
        for i, job in enumerate(meta['jobs'], 1):
            if (path / 'pause').exists():
                return
            key = job['id']
            dest = path / (key + '.native.json')
            if dest.exists() and load(dest)['case'] == job:
                continue
            group, k = job['layout'].split('-')
            result = observed_trial(scene, programs[job['revision']], job,
                                    plans[group][int(k)][0], paint, path)
            temp = dest.with_suffix('.tmp')
            temp.write_text(json.dumps(result, indent=2,
                                       default=lambda x: x.item(), allow_nan=False) + '\n')
            temp.replace(dest)
            print(i, key, result['ok'], result['steps'], result['branch'], flush=True)


def verdict_fields(score):
    if not score or score.get('error'):
        return ''
    return json.dumps({k: v for k, v in score.items()
                       if k not in ('frames', 'steps', 'seconds', 'success')},
                      separators=(',', ':'), sort_keys=True)


def observation_summary(job, n, c):
    """The browser completes a second live run before receiving fixed RGB."""
    fixed = c['fixed']
    masks = [x[-1] for x in n.get('masks', [])]
    same = (fixed['used'] == len(n['cameras']) and fixed['steps'] == n['steps']
            and fixed['error'] == n['err'].split('(')[0] and fixed['different'] == 0)
    match = sum(a == b for a, b in zip(masks, fixed['masks']))
    common = c['aligned']
    prefix = c['initial']
    last_at = max((x['i'] + 1 for x in common if x['step'] <= prefix), default=0)
    first = common[0] if common else {}
    root = 'https://lv-robotics-lab.github.io/awesome-heuristic-learning/'
    url = root + f"?layout={job['layout']}&revision={job['revision']}#jepa1827"
    return dict(trial=job['id'], seed=job['seed'], task=job['task'], start_url=url,
                published=int(job['published']), native=int(n['ok']), chrome=int(c['ok']),
                published_steps=job['recorded'], native_steps=n['steps'], chrome_steps=c['steps'],
                native_branch=(n['branch'] or {}).get('line', ''),
                chrome_branch=(c['branch'] or {}).get('line', ''),
                native_error=n['err'].split('(')[0], chrome_error=c['err'],
                native_fault=n['fault'] or '', chrome_fault=c['fault'] or '',
                native_requests=len(n['cameras']), chrome_requests=len(c['cameras']),
                live_prefix_1e_9=prefix, aligned_frames=len(common),
                first_rgb_mae=first.get('mae', ''), last_aligned_request_before_split=last_at,
                fixed_requests=fixed['used'], fixed_controls=fixed['steps'],
                fixed_max_abs=fixed['max_abs'], fixed_matches=int(same),
                fixed_masks=len(masks), fixed_masks_matching=match,
                native_checks=verdict_fields(n['score']), chrome_checks=verdict_fields(c['score']))


def fixed_web_inputs(path, entry, program, web):
    """Feed the actual Chrome images to native Python, with no simulation."""
    def stream(name, dtype, shape):
        data = gzip.decompress((path / (entry + '.web.' + name + '.gz')).read_bytes())
        assert sha(data) == web[name], (entry, name)
        return np.frombuffer(data, dtype=dtype).reshape(shape)

    cameras = web['cameras']
    frames = stream('images', 'u1', (len(cameras), 240, 320, 3))
    targets = stream('commands', '<f8', (web['steps'], 14))
    policy = program['policy']()
    frame = None
    error = ''
    steps = seen = 0
    delta = 0.
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', RuntimeWarning)
        try:
            while True:
                out = policy.send(frame)
                frame = None
                if type(out) is int:
                    if seen >= len(cameras) or cameras[seen] != [out, steps]:
                        error = 'Different camera request'
                        break
                    frame = frames[seen].copy()
                    seen += 1
                else:
                    if steps >= len(targets):
                        error = 'Additional control'
                        break
                    assert out.shape == (14,) and np.isfinite(out).all()
                    delta = max(delta, float(np.max(np.abs(out - targets[steps]))))
                    steps += 1
        except StopIteration:
            pass
        except (ValueError, IndexError, TypeError, ArithmeticError) as exc:
            error = type(exc).__name__
    equal = seen == len(cameras) and steps == len(targets) and delta <= 1e-9 and error == web['err']
    return dict(reverse_requests=seen, reverse_controls=steps, reverse_max_abs=delta,
                reverse_matches=int(equal), reverse_error=error)



def report(args, meta):
    programs = load_programs(args.source)
    assert load(args.scratch / 'plan.json') == meta
    rows = []
    for job in meta['jobs']:
        tag = job['id']
        local = load(args.scratch / (tag + '.native.json'))
        web = load(args.scratch / (tag + '.chrome.json'))
        n = load(args.full / (tag + '.native.json'))
        c = load(args.full / (tag + '.chrome.json'))
        assert n['case'] == local['case'] == job
        assert all(local[k] == v for k, v in n.items()), ('native repeat changed', tag)
        assert all(web[k] == v for k, v in c.items()), ('Chrome repeat changed', tag)
        result = observation_summary(job, local, web)
        result.update(fixed_web_inputs(args.scratch, tag, programs[job['revision']], web))
        rows.append(result)
    if not rows:
        print('All verdicts agreed.')
        return
    with args.report.open('w') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    print('Distinct starts', len(rows))
    for key in ['fixed_matches', 'fixed_requests', 'fixed_controls', 'fixed_masks',
                'fixed_masks_matching', 'aligned_frames', 'reverse_matches',
                'reverse_controls', 'reverse_requests']:
        print(key, sum(row[key] for row in rows))
    print('Maximum reverse error', max(row['reverse_max_abs'] for row in rows))
    print('Maximum fixed-input error', max(row['fixed_max_abs'] or 0 for row in rows))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    for name in ('brian', 'source', 'full', 'scratch'):
        p.add_argument(name, type=Path)
    p.add_argument('--report', type=Path)
    options = p.parse_args()
    plans, meta = disagreements(options.full, options.source)
    if options.report:
        report(options, meta)
    else:
        repeat(options, plans, meta)
