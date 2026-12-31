"""Summarize paired observations and verdicts. Never package control or pose sequences."""
import argparse
from collections import Counter
import json
from pathlib import Path


def condense(item):
    frames = item['frames']
    return dict(ticks=item['count'], frames=dict(Counter(frame[0] for frame in frames)),
                firstImageSha256=frames[0][3],
                results=[{k: v for k, v in r.items() if k != 'log'} for r in item['results']])


def total(group):
    s = {}
    for k in ('native', 'browser'):
        rs = [r for test in group for r in test[k]['results']]
        s[k] = dict(attempted=len(rs), passed=sum(bool(r['ok']) for r in rs),
                    ticks=sum(test[k]['ticks'] for test in group),
                    overhead=sum(test[k]['frames'].get('top', 0) for test in group),
                    wrist=sum(test[k]['frames'].get('wrist', 0) for test in group))
    d = [r['firstImage'] for r in group]
    s['groups'] = len(group)
    s['different'] = [r['key'] for r in group if [x['ok'] for x in r['native']['results']] != [x['ok'] for x in r['browser']['results']]]
    s['firstImage'] = dict(meanAbsoluteError=sum(x['mae'] for x in d) / len(d),
                           maxAbsoluteError=max(x['max'] for x in d),
                           exactRGBFraction=sum(x['same'] for x in d) / sum(x['total'] for x in d),
                           withinOneLevel=sum(x['close'] for x in d) / sum(x['total'] for x in d))
    s['maxMotorDifferenceRadBeforeFirstImage'] = max(r['controls']['preCtrl'] for r in group)
    return s


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder', type=Path)
    p.add_argument('--compare', action='store_true', help='compare all per-layout verdicts to the included checks.json')
    p.add_argument('--write', action='store_true', help='update the published validation records')
    a = p.parse_args()
    rows, refs, versions, groups = [], {}, {}, {}
    def order(fn):
        mode, seed, *p = fn.name.split('.chrome.')[0].split('-')
        return bool(p), mode != 'swap', int(seed), tuple(p)

    for fn in sorted(a.folder.glob('*.chrome.json'), key=order):
        key = fn.name.split('.chrome.')[0]
        n = json.loads((a.folder/(key+'.json')).read_text())
        computed = json.loads(fn.read_text())
        b, d = computed['browser'], computed['delta']
        for item in ('mode', 'seed', 'param'):
            assert n[item] == b[item]
        assert [r['ok'] for r in n['results']] == d['native']
        assert [r['ok'] for r in b['results']] == d['browser']
        for ver, rec in (('native', n), ('browser', b)):
            assert rec['versions'] == versions.setdefault(ver, rec['versions'])
        row = dict(key=key, mode=n['mode'], seed=n['seed'], param=n['param'], native=condense(n), browser=condense(b),
                   firstImage=d['firstImage'], controls=d['controls'])
        name = n['mode'] + ('-'+key.split('-')[2] if key.count('-') > 1 else '')
        groups.setdefault(name, []).append(row)
        rows.append(row)
        refs[key] = dict(native=[dict(ok=x) for x in d['native']], browser=[dict(ok=x) for x in d['browser']],
                         ticks=[b['count'], n['count']])
    summary = {key: total(v) for key, v in groups.items()}
    for k, v in summary.items():
        print(k, json.dumps(v))
    tools = Path(__file__).resolve().parent
    if a.compare or a.write:
        for group, count in (('swap', 20), ('stack', 24), ('swap-0.15', 20), ('stack-5', 4)):
            assert [r['seed'] for r in groups[group]] == list(range(count)), group
    if a.compare:
        old = json.loads((tools/'checks.json').read_text())
        def verdicts(cases):
            return {x['key']: {k: [r['ok'] for r in x[k]['results']] for k in ('native', 'browser')} for x in cases}

        current, expected = verdicts(rows), verdicts(old['cases'])
        errors = [k for k, v in expected.items() if current.get(k) != v]
        print('Changed verdicts', {k: current.get(k) for k in errors})
        assert not errors
    if a.write:
        data = dict(versions=versions, summary=summary, cases=rows)
        (tools/'checks.json').write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False)+'\n')
        (tools.parents[1]/'docs/lab/so101/reference.js').write_text(
            '// Display only. The simulation worker never imports this file.\nexport const summaries='+
            json.dumps(refs, separators=(',', ':'))+';\n')


if __name__ == '__main__':
    main()
