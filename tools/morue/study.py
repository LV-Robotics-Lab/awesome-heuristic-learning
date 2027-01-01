"""Index the three-ply comparisons for 'Next change'. Never sent to the engine."""
import csv
import json
from pathlib import Path

root = Path(__file__).resolve().parent
rows = list(csv.DictReader((root/"results.csv").open()))
out = {}
for k in ["king","pair","dev"]:
    records = [r for r in rows if r["set"]==k]
    assert len(records)%3==0
    start = 0 if k=="king" else 1
    positions, changes, unchanged = [], [], 0
    for a,b in zip(records[start::3],records[start+1::3]):
        assert a["id"]==b["id"] and a["limit"]==b["limit"]=="3"
        positions.append(a["id"][len(k)+1:] if k!="dev" else int(a["id"]))
        if a["move"]!=b["move"]:
            changes.append(len(positions))
            unchanged+=a["static"]==b["static"]
    out[k] = dict(n=len(positions),changed=changes,unchanged=unchanged)
    if k!="dev":
        out[k]["line"]=positions
(site:=root.parent.parent/"docs/lab/morue/study.json").write_text(json.dumps(out,separators=(",",":"))+"\n")
print({k:[len(v['changed']),v['n'],v['unchanged']] for k,v in out.items()})
