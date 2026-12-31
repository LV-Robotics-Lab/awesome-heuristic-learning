"""Summarize paired test runs. Does not label 'no fall' as success."""
import csv
import json
import sys
from pathlib import Path

runs=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(parents=True,exist_ok=True)

def read(path):
    return json.loads(path.read_text())

native,node,chrome,bare=[read(runs/(key+".json")) for key in ("native","node","chrome","bare")]
records=[native,node,chrome,bare]
fallback=read(Path(sys.argv[3])/"chrome.json") if len(sys.argv)>3 else None
if fallback:
    records.append(fallback)
if len({d["revision"] for d in records})!=1:
    raise ValueError("Version mismatch")
if len({len(d["results"]) for d in records})!=1 or len(chrome["results"])!=18:
    raise ValueError("Missing course")
details=[]
csvrows=[]

for i,(p,n,c,b) in enumerate(zip(*(d["results"] for d in records[:4]),strict=True)):
    if not p["name"]==n["name"]==c["name"]==b["name"]:
        raise ValueError("Run order mismatch")
    if c["name"]!=n["name"] or c["course"]!=n["course"] or c["mu"]!=n["mu"]:
        raise ValueError("Settings mismatch")
    if not all(c[key]==b[key] for key in b):
        raise ValueError("Browser tracing changed a trajectory")
    if fallback:
        fb=fallback["results"][i]
        if fallback["jspi"] or fb["hashes"]!=b["hashes"]:
            raise ValueError("JSPI fallback mismatch")
    identical={"browserTrace":c["hashes"]==b["hashes"],"browserVsNode":c["hashes"]==n["hashes"]}
    if fallback:
        identical["fallbackTrace"]=True
    tags={"set":"author_window" if i<16 else "extra","course":c["course"],"test":c["name"],
        "mu":c["mu"],"horizon_ticks":c["horizon"]}
    row=dict(tags)
    result=dict(tags)
    for lang,r in (("node",n),("chrome",c),("native",p)):
        row[lang+"_ticks"]=r["ticks"]
        row[lang+"_fall"]=int(r["fall"])
        for a,x in zip("xyz",r["xyz"],strict=True):
            row[lang+"_"+a+"_m"]=f"{x:.9f}"
        result[lang]={k:r[k] for k in ["ticks","fall","xyz","hashes"] if k in r}
    same={"node":p["sameInput"],"chrome":c["sameInput"]}
    for lang,v in same.items():
        row[lang+"_vs_numpy_max_abs"]=format(v["abs_max"],".10g")
        row[lang+"_vs_numpy_outside"]=v["exceeded"]
    for label,value in identical.items():
        row[label+"_exact"]=int(value)
    result["identicalInputsVsNumPy"]=same
    result["allSixStreamHashesMatch"]=identical
    result["latchedTicksChrome"]=c["latchedTicks"]
    result["firstTickPauses"]=c["pauses"]
    csvrows.append(row)
    details.append(result)

def summary(rows):
    results={}
    for key in ("node","chrome","native"):
        target={"ticks":sum(r[key]["ticks"] for r in rows),
                "noFall":sum(1 for r in rows if not r[key]["fall"])}
        if key!="native":
            pairs=[r["identicalInputsVsNumPy"][key] for r in rows]
            target.update({"numPyOutputs":sum(r["inputs"]*29 for r in pairs),
                           "maxAbs":max(r["abs_max"] for r in pairs),
                           "outside":sum(r["exceeded"] for r in pairs)})
        results[key]=target
    return results

report=dict(revision=chrome["revision"],platform=native["platform"],python=native["python"],
            numpy=native["numpy"],mujoco=native["mujoco"],node=node["node"],chrome=chrome["chromium"],
            browserSources=chrome["origins"],authorTableSha256=native["packed"],
            authorWindows=summary(details[:16]),extraProbes=summary(details[16:]),runs=details)
if fallback:
    report.update({"fallbackChrome":fallback["chromium"],"fallbackFirstTickPauses":fallback["results"][0]["pauses"]})
(out/"results.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
with (out/"results.csv").open("w",newline="") as stream:
    writer=csv.DictWriter(stream,fieldnames=list(csvrows[0]),lineterminator="\n")
    writer.writeheader()
    writer.writerows(csvrows)
print(report["authorWindows"])
