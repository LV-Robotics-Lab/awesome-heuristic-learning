"""Summarize all paired trials, retaining the original order and mismatches."""
import json
import sys
from pathlib import Path
full, native = [json.loads(Path(x).read_text()) for x in sys.argv[1:]]
assert full['matching']==full['commands']==len(full['results'])==512
assert len(native)==10
report = dict(runtime='WebAssembly SIMD' if full['accelerated'] else 'WebAssembly scalar',
              matchingCommandArrays=full['matching'], commandsPerArray=[3000,22],
              maxMetricError=max(t['maxMetricError'] for t in native), sample=native)
for base in [False,True]:
    rows = [r for r in full['results'] if r['base']==base]
    assert len(rows)==256 and all(r['expected']['exact'] for r in rows)
    trials = {}
    for k in ['passed','horizontal']:
        trials[k] = dict(wasm=sum(r[k] for r in rows), published=sum(r['expected'][k] for r in rows),
            matching=sum(r[k]==r['expected'][k] for r in rows))
    for row, trial in zip(rows,[t for t in native if t['base']==base]):
        expected=row['expected']
        assert row['seed']==trial['seed']
        assert expected['passed']==trial['nativePass'] and expected['horizontal']==trial['nativeHorizontal']
        assert abs(expected['seconds']-trial['nativeSeconds']) < 1e-8
        assert abs(expected['effective']-trial['nativeEffective']) < 1e-8
    trials['columns']=['seed','commandSHA256','wasmSteps','wasmEffective','wasmPass','wasmHorizontal',
                       'publishedSteps','publishedEffective','publishedPass','publishedHorizontal']
    trials['cases']=[]
    for r in rows:
        a=r['expected']
        trials['cases'].append([r['seed'],a['sha'],r['steps'],round(r['effective'],6),r['passed'],r['horizontal'],
                                round(a['seconds']*200),round(a['effective'],6),a['passed'],a['horizontal']])
    report['base' if base else 'swivel']=trials
print(json.dumps(report,indent=2))
