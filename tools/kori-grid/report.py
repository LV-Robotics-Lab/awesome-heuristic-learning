"""Compare the original run, the browser and both public result tables."""
import json
from pathlib import Path
import sys
from collections import defaultdict
import hashlib

def rows(p):
    return list(map(json.loads,Path(p).read_text().splitlines()))

native,browser=map(rows,sys.argv[1:3])
summary=defaultdict(list)
assert len(native)==len(browser)==2400
for (t,seed,v,source,published),actual in zip(native,browser,strict=True):
    assert actual==[t,seed,v,source],(t,seed,v,source[:4],actual[3][:4])
    assert source[:3]==published
    summary[t,v].append((seed,*source[:4]))

groups=[]
for (t,v),data in summary.items():
    assert len({row[0] for row in data})==100
    groups.append(dict(task=t,version=v,trials=len(data),successes=sum(row[1] for row in data),
        actions=sum(row[2] for row in data),sha256=hashlib.sha256(json.dumps(data,separators=(',',':')).encode()).hexdigest()))
assert len(groups)==24
results=dict(commit="1eee18e784b768a96a762386da5f245502f4fa72",
             environment={"minigrid":"3.3.0","gymnasium":"1.4.0"},
             native={"python":"3.12.15","numpy":"2.6.0"},
             browser={"python":"3.14.2","numpy":"2.4.6"},
             cases=len(native),actions=sum(x['actions'] for x in groups),
             successes=sum(x['successes'] for x in groups),different_actions=0,different_observations=0,
             different_archive_scores=0,groups=groups)
Path(__file__).with_name('verified.json').write_text(json.dumps(results,indent=2)+'\n')
print(results["successes"], results["actions"])
