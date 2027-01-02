"""Publish per-seed comparisons separately from the simulator's inputs."""
from pathlib import Path
import json
import sys

raw = json.loads(Path(sys.argv[1]).read_text())
runs = raw["results"]
assert len({r['seed'] for r in runs}) == len(runs) == 202
cases = [r for r in runs if r['seed'].isdecimal() and int(r['seed']) >= 7000]
assert sorted(int(r["seed"]) for r in cases) == list(range(7000,7192))
gains = [100*(r['mwh']/r['vaneMwh']-1) for r in cases]
peaks = {k:max(r["diffs"][k] for r in runs) for k in runs[0]["diffs"]}
assert max(peaks.values()) < 1e-9
output = dict(
    repo="travisergodic/pywake-heuristic-learning",
    commit="fa663ec448ffd92fb69ff818fd91538db9f8e32e",
    native=dict(numpy='2.5.5',pywake='2.6.20',physics='main',sensors='turbine'),
    wasm=dict(numpy=raw['numpy'],physics='uniform main port',sensors='turbine'),
    pairs=len(runs), intervals=sum(r['steps'] for r in runs),
    stops=sum(r['events'] for r in runs), maxAbsoluteDifferences=peaks,
    holdout3=dict(count=len(gains),meanGainPercent=sum(gains)/len(gains),
                  winsOverPoint001Percent=sum(g>.001 for g in gains),
                  negative=sum(g<0 for g in gains), minPercent=min(gains),maxPercent=max(gains)),
    columns=['seed','turbines','intervals','nativeV20MWh','nativeV00MWh','chromeV20MWh','chromeV00MWh','stops'],
    results=[[r[k] for k in ('seed','n','steps','nativeMwh','nativeVaneMwh','mwh','vaneMwh','events')] for r in runs])
print(output["holdout3"])
Path(__file__).with_name('verified.json').write_text(json.dumps(output,indent=2)+'\n')
