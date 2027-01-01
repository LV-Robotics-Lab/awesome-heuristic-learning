"""Join the three experiments by released controller and test name."""
import argparse
import csv
import json
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlencode

DEST = Path(__file__).resolve().parent
PAGE = 'https://lv-robotics-lab.github.io/awesome-heuristic-learning/'


def index(records, key='test'):
    d = {}
    for r in records:
        name = r['run'], r[key]
        assert name not in d, name
        d[name] = r
    return d


def table(path, rows):
    with path.open('w', newline='') as f:
        out = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        out.writeheader()
        out.writerows(rows)


def report(root, native, browser, commands, out):
    out.mkdir(exist_ok=True, parents=True)
    release = root/'data/results.csv'
    with release.open(newline='') as f:
        entries = list(csv.DictReader(f))
    truth = index((r for r in entries if r['run'].startswith('solid-')), 'ride')
    assert len(entries) == 672 and len(truth) == 420
    a, b = (index(map(json.loads, path.read_text().splitlines())) for path in (native, browser))
    assert a.keys() == b.keys() == truth.keys()
    comparisons = []
    changed = []
    for key, item in truth.items():
        run, ride = key
        ref, actual = a[key], b[key]
        mount = item['setup']
        assert ref['published'] == item['result']
        assert ref['passed'] == (item['finished'] == 'True')
        assert ref['steps']/20 == float(item['sim_time_s'])
        expected = 'finish' if ref['passed'] else 'timeout' if ref['result'].startswith('OUT') else 'fall'
        result = 'finish' if actual['passed'] else 'timeout' if actual['timed_out'] else 'fall'
        if expected != result:
            changed.append(key)
        query = urlencode(dict(bike=mount, rider=run.split('-')[-1], ride=ride, bikeAt='end'))
        comparisons.append(dict(program=run, condition=ride, within_practice_range=int(item['inside_practice_range']=='True'),
            published=item['result'], native=expected, chrome=result,
            native_ticks=ref['steps'], chrome_ticks=actual['steps'],
            native_gates='/'.join(map(str,ref['gates'])), chrome_gates='/'.join(map(str,actual['gates'])),
            native_post=int(ref['hit']), chrome_post=int(actual['hit']),
            first_post_tick=actual['posts'][0][0] if actual['posts'] else '',
            chrome_grip_or_clip_changes=actual['changes'], push_ms=actual['shove'],
            controller_lines=actual['lines'], python_calls=actual['calls'],
            native_qpos_sha256=ref['qpos'], chrome_qpos_sha256=actual['qpos'],
            run=PAGE+'?'+query+'#g1bike'))
    table(out/'compare.csv', comparisons)
    tests = sorted(json.loads(commands.read_text()), key=lambda x:(x['run'],x['ride']))
    repeated = index(tests,'ride')
    assert set(changed) <= repeated.keys() <= truth.keys()
    for key,r in repeated.items():
        assert r['steps']==a[key]['steps'], key
        assert r['exceeds'] == 0 and r['peak'] <= 1e-9, key
        (r['max_tick'],r['max_output'])=r.pop('maxAt') or ('','')
    table(out/'commands.csv',tests)
    summary=dict(results_sha256=sha256(release.read_bytes()).hexdigest(),
        chrome=sorted({x['chrome'] for x in b.values()}),
        total=len(truth),native_result_matches=sum(x['published']==x['result'] for x in a.values()),
        native_finishes=sum(x['passed'] for x in a.values()),chrome_finishes=sum(x['passed'] for x in b.values()),
        native_timeouts=sum(x['result'].startswith('OUT') for x in a.values()),
        chrome_timeouts=sum(x['timed_out'] for x in b.values()),
        same_finish_flag=sum(a[k]['passed']==b[k]['passed'] for k in truth),
        same_verdict=len(truth)-len(changed),same_stop_tick=sum(a[k]['steps']==b[k]['steps'] for k in truth),
        same_gate_ticks=sum(a[k]['gates']==b[k]['gates'] for k in truth),
        same_contact_flag=sum(a[k]['hit']==b[k]['hit'] for k in truth),
        same_qpos_digest=sum(a[k]['qpos']==b[k]['qpos'] for k in truth),
        chrome_controller_ticks=sum(x['steps'] for x in b.values()),
        chrome_lines=sum(x['lines'] for x in b.values()),chrome_calls=sum(x['calls'] for x in b.values()),
        same_input=dict(trials=len(tests),ticks=sum(x['steps'] for x in tests),
                        outputs=sum(x['count'] for x in tests),equal=sum(x['exact'] for x in tests),
                        max_abs_error=max(x['peak'] for x in tests)))
    (out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    print(json.dumps(summary))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('root','native','browser','commands'):
        parser.add_argument(name,type=Path)
    parser.add_argument('--out',type=Path,default=DEST)
    args=parser.parse_args()
    report(**vars(args))
