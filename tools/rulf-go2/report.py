"""Compare a complete native log with full or explicitly limited browser runs and check the separately instrumented sample."""
import argparse
import json
import gzip
import hashlib
from pathlib import Path
from collections import Counter

def key(job):
    return (job["scene"], job.get("row", -1), job["mode"])

def logs(path, count):
    with path.open() as src:
        records = [json.loads(line) for line in src]
    result = {key(item["job"]):item for item in records}
    if len(result) != count or len(records) != count:
        raise ValueError(f"Expected {count} unique jobs in {path}")
    return result

def summarize(rows):
    total = len(rows)
    result = {"walks": total, "passes": sum(row["passed"] for row in rows.values()),
              "steps": sum(row["steps"] for row in rows.values())}
    for name, group in (
        ("targeted_30", range(0,2048,2)),
        ("balanced",range(2048,2560,2)),
        *((f"balanced_{h}", [i for i in range(2048,2560,2) if (i>>5)%4==h//15]) for h in (0,15,30,45))
    ):
        # Only compare complete pairs across all three modes.
        group = [k for k in group if all(("pair",i,m) in rows for i in (k,k+1) for m in ("V20","V29","raw"))]
        if not group:
            continue
        result[name] = data = {"pairs":len(group)}
        for m in ("V20","V29","raw"):
            pairs = [(rows[("pair",k,m)]["passed"],rows[("pair",k+1,m)]["passed"]) for k in group]
            data[m] = {"unforced":sum(a for a,b in pairs), "two_pushes":sum(b for a,b in pairs),
                       "both":sum(bool(a and b) for a,b in pairs)}
    return result

def diff(a,b):
    changes = {}
    for field in ("passed","failure","steps","windows","decisions"):
        if a[field] != b[field]:
            changes[field] = [a[field], b[field]]
    for k,val in a["metrics"].items():
        if val != b["metrics"][k]:
            changes[k] = [val, b["metrics"][k]]
    return changes

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for k in ("native","browser","trace","out"):
        p.add_argument(k,type=Path)
    p.add_argument("--log",type=Path,help="Save the paired evidence as one compressed JSON record per walk")
    p.add_argument("--prefix",type=int,default=7701,help="Require exactly this many direct runs in native order")
    args=p.parse_args()
    if not 21 <= args.prefix <= 7701:
        p.error("prefix must include all A/B/C modes and at most 7,701 jobs")
    fields={"native":args.native.with_suffix(".meta"),
            "browser":Path(str(args.browser)+".meta"),"trace":Path(str(args.trace)+".meta")}
    versions={k:json.loads(v.read_text()) for k,v in fields.items()}
    if len(set(m["commit"] for m in versions.values())) != 1:
        raise ValueError("Logs refer to different commits")
    if not (versions["native"]["full"] and versions["browser"]["all"] and
            not versions["browser"]["trace"] and versions["trace"]["trace"] and not versions["trace"]["all"]):
        raise ValueError("Expected full native, direct browser, and traced sample runs")
    if any(versions["browser"][f]!=versions["trace"][f] for f in ("version","files","fused","scalar")):
        raise ValueError("Trace and direct browser builds differ")
    native,chrome,trace=(logs(getattr(args,k),count) for k,count in (
        ("native",7701),("browser",args.prefix),("trace",39)))
    expected_trace = {k for k in native if k[0]!="pair" or k[1] in (396,397,2176,2177,2280,2281)}
    if list(chrome) != list(native)[:args.prefix] or trace.keys() != expected_trace:
        raise ValueError("Job selectors differ")
    traced=Counter()
    for k,r in trace.items():
        if k in chrome and (r["history"] != chrome[k]["history"] or diff(r,chrome[k])):
            raise ValueError(f"Direct runs disagree at {k}")
        if r["trace"]["history"]!=r["history"] or r["trace"]["steps"]!=r["steps"]:
            raise ValueError(f"Instrumented result differs from Chrome at {k}")
        traced.update({f:r["trace"][f] for f in ("events","steps","legs","cycles")})
    traced_changes = [{"job":r["job"],"native_browser":delta} for k,r in trace.items() if (delta:=diff(native[k],r))]
    changes=[]
    hashes=Counter()
    groups=Counter()
    checks={"same":0,"different":0,"no_frozen_reference":0}
    for k,ref in native.items():
        checks[{True:"same",False:"different",None:"no_frozen_reference"}[ref["same"]]]+=1
        if k not in chrome:
            continue
        cur=chrome[k]
        part="round37" if k[0]=="pair" else "abc"
        hashes[part]+=ref["history"]==cur["history"]
        groups[part]+=1
        delta=diff(ref,cur)
        if delta:
            changes.append({"job":cur["job"],"native_browser":delta})
    report={
        "versions":versions,
        "direct_coverage":{"checked":len(chrome),"total":len(native),"complete":len(native)==len(chrome),
                           "last_job":next(reversed(chrome.values()))["job"]},
        "traced_sample_vs_native":{"runs":len(trace),"output_changes_excluding_hash":traced_changes,
                                   "history_sha256_matches":sum(native[k]["history"]==r["history"] for k,r in trace.items())},"jobs":dict(groups),"native_vs_published":checks,
        "native":summarize(native),"browser":summarize(chrome),
        "history_sha256_matches":dict(hashes),
        "verdict_changes":sum("passed" in d["native_browser"] for d in changes),
        "output_changes_excluding_hash":changes,
        "traced_vs_direct":{"runs":len(trace),"identical_hashes":len(trace),**traced,
                            "sample_rows":sorted(set(k[1] for k in trace if k[0]=="pair")),
                            "focused_modes":sorted(set(k[2] for k in trace if k[0]!="pair"))},
        "abc":[{"job":cur["job"],"passed":cur["passed"],"metrics":cur["metrics"],
                "decisions":cur["decisions"]} for k,cur in chrome.items() if k[0]!="pair"]}
    if args.log:
        with args.log.open("wb") as stream,gzip.GzipFile(fileobj=stream,filename="",mode="wb",mtime=0) as out:
            for k,ref in native.items():
                record={"job":ref["job"],"native":{a:b for a,b in ref.items() if a!="job"},
                        "browser":{a:b for a,b in chrome[k].items() if a not in ("job","delta")} if k in chrome else None}
                if k in trace:
                    record["trace"]=trace[k]["trace"]
                    if k not in chrome:
                        record["sample_direct"]={a:b for a,b in trace[k].items() if a not in ("job","delta","trace")}
                out.write((json.dumps(record,separators=(",",":"),sort_keys=True)+"\n").encode("utf8"))
        report["paired_log"]={"name":args.log.name,"sha256":hashlib.sha256(args.log.read_bytes()).hexdigest()}
    args.out.write_text(json.dumps(report,indent=2)+"\n")
    print("Outputs differing apart from trajectory SHA-256:",len(changes))
    print("Pass/fail differences:",report["verdict_changes"])

if __name__=="__main__":
    main()
