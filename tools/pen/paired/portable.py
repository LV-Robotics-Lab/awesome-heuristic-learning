"""Compare the portable solver's recorded samples to the same Chrome build."""
from argparse import ArgumentParser
import json
from pathlib import Path

from compare import read_jsonl

p = ArgumentParser(description=__doc__)
p.add_argument("main", type=Path)
p.add_argument("portable", type=Path)
a = p.parse_args()
main, small = (read_jsonl(path, ["grip", "seed"]) for path in (a.main, a.portable))
rows = []
for key, record in sorted(small.items()):
    primary = main[key]
    assert not record["accelerated"] and record["chrome"] == primary["chrome"]
    assert record["refSHA"] == primary["refSHA"] and record["commands"] == primary["commands"]
    assert record["eye"] == primary["eye"]
    assert record["steps"] == primary["steps"]
    assert record["plan"] == primary["plan"]
    rows.append(dict(grip=key[0], seed=key[1], commands=record["commands"], steps=record["steps"],
                     passSame=record["score"]["passed"] == primary["score"]["passed"],
                     sameSamples=record["frames"] == primary["frames"], samples=len(record["frames"]),
                     identicalScore=record["score"] == primary["score"],
                     turnError=abs(record["score"]["turns"] - primary["score"]["turns"])))
assert len(rows) >= 4
print(json.dumps(dict(chrome=primary["chrome"], acceleratedMain=primary["accelerated"], checks=rows), indent=2))
