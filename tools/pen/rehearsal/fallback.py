"""Compare the software and hardware FMA paths on identical release IDs."""
import json
from pathlib import Path
import sys


def indexed(file):
    rows = [json.loads(line) for line in Path(file).read_text().splitlines()]
    data = {(row["variant"], row["seed"]): row for row in rows}
    assert data and len(rows) == len(data)
    return data


regular, fallback = map(indexed, sys.argv[1:3])
assert all(not r["fused"] for r in fallback.values())
out = {"browser": next(iter(fallback.values()))["chrome"], "runs": len(fallback),
       "variants": sorted({v for v, s in fallback}), "seeds": sorted({s for v, s in fallback}),
       "trials": sum(r["count"] for r in fallback.values()),
       "excluded": ["seconds", "fused"], "differences": []}
assert set(fallback) == {(v, s) for v in out["variants"] for s in out["seeds"]}
for key, b in fallback.items():
    a = regular[key]
    assert a["fused"] and a.keys() == b.keys()
    mismatch = [k for k in a if k not in out["excluded"] and a[k] != b[k]]
    if mismatch:
        out["differences"].append([*key, mismatch])
print(json.dumps(out, indent=2))
