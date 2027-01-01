"""Verify the fixed deployment and sort its starts. Do not package solved trajectories."""
from argparse import ArgumentParser
from collections import Counter
import json
from pathlib import Path

from source import (COMMIT, HERE, NAMES, SELECTION, SHIPPED, SITE, SUMS, TASKS, WITNESSES,
                    cases, check, sha)


def compact(obj):
    return json.dumps(obj, separators=(",", ":"))


def audit(root, rows):
    summary = dict(pin=COMMIT, manifest_sha256=SUMS, previous_seed_count=
                   len(set(json.loads((root/"provenance/previous-seeds.json").read_text()))))
    for family in ("frozen", "fresh"):
        tests = [r for key,r in rows.items() if (family == "fresh") == key.startswith("7-")]
        assert len(tests) == (6000 if family == "frozen" else 1000)
        groups = summary[family] = []
        for i, task in enumerate(TASKS):
            for extra in (False, True):
                sub = [r for r in tests if r["task"] == task and r["extra"] == extra]
                frames = Counter()
                for row in sub:
                    t = row["trace"]
                    assert t[0]["tick"] == 0 and t[0]["view"] == 0
                    if i < 2:
                        assert t[1]["tick"] == 408 and len(t) >= 5 and all(j["view"] == 0 for j in t)
                        assert all(x["tick"] < y["tick"] for x,y in zip(t,t[1:]))
                    else:
                        assert [j["view"] for j in t] == [[0,1,2],[0,3,4],[0,5]][i-2]
                        assert all(j["tick"] == 0 for j in t)
                    frames.update([len(t)])
                stats = dict(task=task, extra=extra, n=len(sub),
                             passed=sum(r["result"]["passed"] for r in sub),
                             steps=dict(Counter(r["steps"] for r in sub)), frames=dict(frames))
                if i == 1:
                    stats["targets"] = dict(Counter(r["result"]["push_target"] for r in sub))
                groups.append(stats)
    return summary


def prepare(root):
    digest = check(root)
    rows = cases(root)
    SITE.mkdir(exist_ok=True, parents=True)
    info = {}
    for src,dst in SHIPPED.items():
        data = (root/src).read_bytes()
        (SITE/dst).write_bytes(data)
        info[dst] = [len(data), sha(data)]
    manifest = dict(commit=COMMIT, source=digest["source/camera.py"], files=info)
    (SITE/"manifest.js").write_text("export default "+compact(manifest)+";\n")
    (SITE/"starts.js").write_text("// Public input IDs only. See tools/hlr6/prepare.py.\n"+
        "export const tasks="+compact(NAMES)+";\nexport const names="+compact(TASKS)+";\n"+
        "export const seeds=[\n"+",\n".join(
            compact([rows[f"{b}-{j}"]["seed"] for j in range(1000)]) for b in range(1,8))+"\n];\n")
    (HERE/"pin.json").write_text(json.dumps(digest, indent=2)+"\n")
    (HERE/"published.json").write_text(json.dumps(audit(root, rows), indent=2)+"\n")
    (HERE/"sample.json").write_text(json.dumps(dict(keys=SELECTION, witness=WITNESSES), indent=2)+"\n")
    print("Verified",len(rows),"records and",len(digest),"source files")


if __name__ == "__main__":
    ap = ArgumentParser(description=__doc__)
    ap.add_argument("checkout", type=Path)
    prepare(ap.parse_args().checkout.resolve())
