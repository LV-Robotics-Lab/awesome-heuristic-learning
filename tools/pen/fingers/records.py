"""Build the on-demand comparison tables. These are never inputs to the simulation."""
import argparse
import csv
import gzip
import json
from pathlib import Path

from compare import PLAN, HERE, SITE, stats, table


def ablations(rows):
    plans = PLAN['groups']
    pairs = sorted(g[:2] for g in plans if g.endswith('g'))
    assert len(pairs) == 11
    # The released coarse script already has the tuned duration on six pairs.
    nofine = {p: p + ('a' if p+'a' in plans else 'g') for p in pairs}
    assert sum(k.endswith('a') for k in nofine.values()) == 5
    trials = {(r['group'], r['seed']): r for r in rows}
    assert len(trials) == len(rows)
    for parts in ['T','A','B','C','D','E','DE']:
        for program in ('t','g'):
            treated = [r for r in rows if r['group'].endswith(program)
                       and r['group'][:2] in pairs and r['split'] in parts]
            controls = [trials[nofine[r['group'][:2]],r['seed']] for r in treated]
            assert len(controls) == len(parts)*PLAN['size']*len(pairs)
            for runtime in ('native','chrome'):
                p,h,s = [runtime+'_'+field for field in ('passed','hold','sequence')]
                control = sum(int(r[p]) for r in controls)
                treatment = sum(int(r[p]) for r in treated)
                changed = [(a,b) for a,b in zip(controls,treated,strict=True) if a[s] != b[s]]
                gains = sum(a[p] < b[p] for a,b in changed)
                losses = sum(a[p] > b[p] for a,b in changed)
                assert treatment-control == gains-losses
                holds = sum(a[h] != b[h] for a,b in changed)
                assert holds == (0 if program=='t' else len(parts)*PLAN['size']*5)
                yield dict(split=parts,runtime=runtime,variant=program,runs=len(controls),
                           no_fine_pass=control,variant_pass=treatment,loop_changes=len(changed),
                           hold_changes=holds,gained=gains,lost=losses,net=gains-losses)


def build(path, out, effects):
    with gzip.open(path, 'rt', newline='') as f:
        rows = list(csv.DictReader(f))
    count = len(PLAN['splits']) * PLAN['size']
    assert len(rows) == len(PLAN['groups']) * count
    data = stats(rows)
    for key in ('command_changes', 'hold_changes', 'touch_changes',
                'native_warnings', 'chrome_warnings'):
        assert data[key] == 0, (key, data[key])
    out.mkdir(exist_ok=True, parents=True)
    seen = {}
    def record(row, name):
        return [int(row[name + '_passed']), float(row[name + '_turns']),
                int(row[name + '_floor'] or 0)]
    for row in rows:
        code = row['group']
        assert code in PLAN['groups']
        group = seen.setdefault(code[:2], {}).setdefault(code[2], [])
        assert int(row['seed']) == PLAN['first'] + len(group)
        assert row['split'] == PLAN['splits'][len(group) // PLAN['size']]
        group.append([int(row['native_hold']), *record(row, 'native'), *record(row, 'chrome')])
    assert len(seen) == 18
    for pair, tables in sorted(seen.items()):
        assert all(len(group) == count for group in tables.values())
        payload = json.dumps(tables, separators=(',', ':'))
        (out / (pair + '.json')).write_text(payload + '\n')
    effects.write_bytes(table(list(ablations(rows))))
    print('Prepared', len(rows), 'paired records in', len(seen), 'files')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('trials', type=Path, nargs='?', default=HERE/'trials.csv.gz')
    ap.add_argument('--out', type=Path, default=SITE/'records')
    ap.add_argument('--effects', type=Path, default=HERE/'effects.csv')
    args = ap.parse_args()
    build(args.trials, args.out, args.effects)
