"""Pair the sampled conditions, not the results. Emit only our measurements and audit flags."""
from pathlib import Path
from statistics import median
from collections import Counter, defaultdict
import argparse
import json
import csv


def forward(row):
    return row['stop'] == 'complete' and row['distance_cm'] > 2.00


def core(rows):
    paired = defaultdict(dict)
    tally = Counter()
    travel = [[], []]
    for record in rows:
        row = record['given']
        key = (row['stage'], row['name'], row['surface'], row['seed'])
        assert row['arm'] not in paired[key]
        paired[key][row['arm']] = record
    result = {}
    for implementation in ('given', 'native', 'browser'):
        for name in ('start', 'scalar', 'no_drive'):
            arm = [p[name][implementation] for p in paired.values() if name in p]
            if not arm:
                continue
            stats = dict(total=len(arm), passed=sum(map(forward, arm)), stops=dict(Counter(r['stop'] for r in arm)))
            for floor in ('mat', 'wood', 'edge'):
                floor_cases = [p[name][implementation] for k, p in paired.items() if name in p and k[2] == floor]
                stats[floor] = sum(map(forward, floor_cases))
                stats[floor + '_n'] = len(floor_cases)
            stats['wood_finish'] = sum(r.get('wood_finish', False) for r in arm)
            result.setdefault(implementation, {})[name] = stats
        tally.clear()
        travel = [[], []]
        for pair in paired.values():
            if 'scalar' not in pair or 'no_drive' not in pair:
                continue
            a, b = pair['scalar'][implementation], pair['no_drive'][implementation]
            tally[''.join('pass' if forward(r) else 'fail' for r in (a, b))] += 1
            if forward(a) and forward(b):
                for out, x in zip(travel, (a, b)):
                    out.append(x['distance_cm'])
        result[implementation]['same_case'] = dict(outcomes=dict(tally),
            median_among_two_passes=[median(x) if x else None for x in travel])
    for field in ('native', 'browser'):
        delta = Counter(r['given']['arm'] for r in rows if forward(r[field]) != forward(r['given']))
        result[field]['pass_changed_vs_given'] = {k: delta[k] for k in result[field] if k != 'same_case'}
    return result


def totals(rows):
    vals = Counter()
    for r in rows:
        assert r['traceEqualsLiteral']
        vals['nativeEqualsGiven'] += r['given'] == r['native']
        vals['browserEqualsGivenPass'] += forward(r['browser']) == forward(r['given'])
        vals['traceMatchesLiteral'] += r['traceEqualsLiteral']
        vals['sameSubstepClockThroughCommonCalls'] += r['commonClock']
        vals['inputChangedOver1e_9'] += r['firstChangedInput'] is not None
        for k in ('nativeCalls', 'commands', 'integration_steps', 'browserTicks', 'statements'):
            vals[k] += r[k]
    return dict(total=len(rows), maxTargetError=max(r['maxTargetError'] for r in rows),
                maxInitialPositionError=max(r['initialPoseDelta'] or 0. for r in rows), **vals)


def flat(r):
    a, b = r['native'], r['browser']
    out = dict(reset=r['group'], cohort='fresh' if (a['seed'] or 0) >= 431501 else 'development',
        stage=a['stage'], surface=a['surface'], start_pose=a['name'], seed=a['seed'] or 'fixed', arm=a['arm'],
        given_pass=int(forward(r['given'])), native_exact=int(a == r['given']))
    for label, x in [('native', a), ('chrome', b)]:
        out[label + '_pass'] = int(forward(x))
        for k in ('stop', 'distance_cm', 'finish_cm', 'yaw_deg', 'tilt_deg', 'peak_ma', 'wood_touch', 'wood_finish'):
            out[label + '_' + k] = x.get(k)
    out.update(native_calls=r['nativeCalls'], chrome_calls=r['commands'],
               native_substeps=r['integration_steps'], chrome_substeps=r['browserTicks'],
               trace_checks=r['statements'], same_input_max_goal_delta_rad='%.5g' % r['maxTargetError'],
               trace_final_exact=int(r['traceEqualsLiteral']), initial_pose_max_delta=r['initialPoseDelta'],
               first_control_input_delta_above_1e_9=r['firstChangedInput'],
               same_common_clock=int(r['commonClock']), final_qpos_max_delta='%.5g' % r['finalDelta'])
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('measurements', type=Path)
    ap.add_argument('output', type=Path)
    args = ap.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    summary = {}
    export = []
    reference = {}
    for group in ('reviewed', 'historical'):
        rows = [json.loads(line) for line in (args.measurements / (group + '.jsonl')).read_text().splitlines()]
        assert len(rows) == 918 and [r['i'] for r in rows] == list(range(918))
        assert all(r['group'] == group and r['version'] == rows[0]['version'] for r in rows)
        fresh = [r for r in rows if (r['given']['seed'] or 0) >= 431501]
        development = [r for r in rows if (r['given']['seed'] or 0) < 431501]
        assert len(fresh) == 432
        info = dict(chrome=rows[0]['version'], python_numpy=rows[0]['runtime'], audit=totals(rows),
                    fresh_audit=totals(fresh), fresh=core(fresh), development=core(development))
        summary[group] = info
        # No recorded trajectory, positions or actions. Terminal reference
        # numbers for the score panel, deliberately outside the simulation.
        for r in rows:
            a = r['native']
            label = '/'.join((group, a['stage'], a['surface'], a['name'], str(a['seed'] or 0)))
            reference.setdefault(label, {})[a['arm']] = [a['distance_cm'], int(forward(a)),
                int(a['wood_finish']) if 'wood_finish' in a else None, r['commands'], a['finish_cm']]
        export.extend(flat(r) for r in rows)
        print(group, info['audit'])
        for cohort in ('fresh', 'development'):
            for who in ('native', 'browser'):
                print(cohort, who, [(k, x['passed'], x['wood_finish']) for k, x in info[cohort][who].items()
                                     if 'passed' in x], info[cohort][who]['same_case'],
                      info[cohort][who]['pass_changed_vs_given'])
    with (args.output / 'results.csv').open('w', newline='') as stream:
        csvout = csv.DictWriter(stream, list(export[0]), lineterminator='\n')
        csvout.writeheader()
        csvout.writerows(export)
    (args.output / 'reference.json').write_text(json.dumps(reference, separators=(',', ':')) + '\n')
    (args.output / 'summary.json').write_text(json.dumps(summary, indent=2) + '\n')


if __name__ == '__main__':
    main()
