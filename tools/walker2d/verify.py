"""Build a per-start ledger. Do not treat numerical drift as exact replication."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import statistics

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1]/'docs/lab/envpool/mass'
METHODS = ('adaptive','raw','threshold','fixed')


def records(log):
    cases = [json.loads(line.strip().rstrip(',')) for line in (ASSETS/'cases.js').read_text().splitlines()[2:-1]]
    source = json.loads((ASSETS/'results.json').read_text())
    rows = sorted([json.loads(line) for line in log.read_text().splitlines()], key=lambda x:x['id'])
    assert len(cases)==len(source)==len(rows)==96
    trace = dict(episodes=0, steps=0, controls=0, positions=0, measurements=0)
    details = []
    for i,(row,spec) in enumerate(zip(rows,cases),1):
        seed,onset,mass,sigma = spec
        assert row['id']==i and row['seed']==seed and row['chrome']==rows[0]['chrome']
        assert set(row['rows'])==set(row['evidence'])==set(METHODS)
        (published,p_est),(native,n_est) = source[str(seed)]
        browser = {}
        for k in METHODS:
            v,info = row['rows'][k],row['evidence'][k]
            assert v['finished'] and v['ratio']==mass and v['steps']==info['points']
            assert info['changes']==1 and info['atSwitch'][:2]==[onset,mass]
            n=v['steps']
            trace['steps'] += n
            trace['episodes'] += 1
            trace['controls'] += 6*n
            trace['positions'] += 9*n
            trace['measurements'] += info['updates']
            browser[k]=[n,round(v['score'],6)]
        hist=row['rows']['adaptive']['history']
        estimates = {}
        for offset in [-1,10,50,100,200,400]:
            p,n = p_est.get(str(offset)),n_est.get(str(offset))
            b=hist.get(str(onset+offset))
            estimates[str(offset)] = [round(val[0],8) if val else None for val in (p,n,b)]
        details.append(dict(index=i,seed=seed,onset=onset,mass=mass,sigma=sigma,
            published={k:[n,round(s,6)] for k,(n,s) in published.items()},
            native={k:[n,round(s,6)] for k,(n,s) in native.items()},
            browser=browser,adaptive_mass=estimates))
    totals = {}
    for machine in ['published','native','browser']:
        totals[machine] = {}
        for method in METHODS:
            def full(v,source=machine):
                return v[source][method][0]==1000
            totals[machine][method]=dict(
                completed=sum(full(v) for v in details),
                heavier=sum(full(v) for v in details if v['mass']>1),
                lighter=sum(full(v) for v in details if v['mass']<1),
                mean_return=round(statistics.fmean(v[machine][method][1] for v in details), 6),
                different_from_publication=[v['index'] for v in details if full(v)!=full(v,'published')])
    native_platform = 'Unspecified'
    if sha256((ASSETS/'results.json').read_bytes()).hexdigest()=='e1eb35b240dc1c85caaa6238cdd206efc3e4c6749380b87b15c9f861b4a53e96':
        native_platform = 'macOS arm64, Python 3.12.15, NumPy 2.2.6, Gymnasium 1.2.3, EnvPool 1.4.0'
    return dict(
        conditions='All 96 paired changes, 1-based release order. Completion requires 1,000 steps.',
        versions=dict(chrome=rows[0]['chrome'],mujoco='3.6.0',native=native_platform,
                      browser='CPython 3.14.2, NumPy 2.4.6, MuJoCo WASM'),
        release='https://github.com/chivee/ppl-heustic/blob/3da8450b3d77aa6071dc418e31183e31ab56139e/inertia/results/changes.jsonl',
        policy_commit='74dd99b516dc1cbbe134bd480b8494e970176bf6',
        assets={name:sha256((ASSETS/name).read_bytes()).hexdigest() for name in
                ['engine.bin','scene.bin','bridge.py','cases.js','results.json']},
        browser_instrumentation='Compared six controls and nine post-step positions at every decision against the uninstrumented browser actor. No differences.',
        trace=trace,totals=totals,
        fields='Controller values are [steps, return]. Adaptive mass uses [published, native, browser] at each relative step. A null marks an episode that ended before the checkpoint.',
        cases=details)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('log',type=Path)
    parser.add_argument('output',type=Path,nargs='?',default=HERE/'verification.json')
    args = parser.parse_args()
    result=records(args.log)
    lines=[json.dumps(row,separators=(',',':'),allow_nan=False) for row in result.pop('cases')]
    head=json.dumps(result,indent=2)[:-2]
    args.output.write_text(head+',\n  "cases": [\n    '+',\n    '.join(lines)+'\n  ]\n}\n')
    print(result['trace'])
    print(json.dumps(result['totals'],indent=2))
