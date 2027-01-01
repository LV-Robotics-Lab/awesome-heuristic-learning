"""Summarize both full browser runs. Writes only to the requested directory."""
import argparse
from collections import Counter
import csv
from hashlib import sha256
import json
from pathlib import Path
import re


def load(root,key):
    return json.loads((root/(key+".json")).read_text())


def write(path,value):
    path.write_text(json.dumps(value,indent=2,ensure_ascii=False,allow_nan=False)+"\n")


def report(root,out):
    native=load(root,"native")
    published=load(root,"published")
    a,b=load(root,"primary"),load(root,"software")
    assert a["native"]==b["native"]==native["config"]
    assert a["trials"]==b["trials"] and a["coverage"]==b["coverage"]
    assert not b["engine"]["fast"]
    records=native["records"]
    trials=a["trials"]
    assert trials.keys()==records.keys() and published.keys()<=records.keys()
    assert len(trials)==717 and len(published)==381
    out.mkdir(exist_ok=True,parents=True)
    groups={}
    def counter():return dict(trials=0,ticks=0,passes=0,falls=0,receipts=0)
    total=counter()
    differences=Counter()
    maxima={}
    scores=Counter()
    score_max={}
    ticks={}
    events=0
    with (out/"results.csv").open("w",newline="") as stream:
        writer=csv.writer(stream,lineterminator="\n")
        writer.writerow(["trial","control_ticks","pass","fall","first_crossing_s","elapsed_s","end_x_m",
                         "peak_tilt_deg","max_lateral_m","single_support","switches","upstream_f32_record",
                         "max_abs_tilt_delta_rad","tilt_differences","native_and_browser_f32_sha256",
                         "native_f64_sha256","browser_f64_sha256"])
        for name,t in trials.items():
            ref=records[name]
            assert ref["n"]==t["n"] and t["steps"]
            assert t["packets"]==dict(different=0,max=0,states=0)
            assert t["status"] and t["frameMatch"] and ref["f32"]==t["nativeHash"]==t["f32"]
            if name in published:
                assert t["receipt"] and t["exactScore"]
                assert published[name]["f32"]==ref["f32"]
                assert published[name]["result"]==ref["result"]
            for key,v in t["mismatch"].items():
                differences[key]+=v["count"]
                maxima[key]=max(maxima.get(key,0),v["max"])
            for key,v in t["metricDelta"].items():
                scores[key]+=1
                score_max[key]=max(score_max.get(key,0),v)
            ticks[name]=t["n"]
            events+=t["events"]
            parts=name.split("-")
            group="-".join(parts[:2]) if name.startswith("push") else parts[0]
            s=t["result"]
            for c in [total,groups.setdefault(group,counter())]:
                c["ticks"]+=t["n"]
                c["trials"]+=1
                c["passes"]+=int(s["passed"])
                c["falls"]+=int(s["fell"])
                c["receipts"]+=int(name in published)
            d=t["mismatch"].get("tilt",{})
            def get(k,digits=8):
                return round(s[k],digits) if s.get(k) is not None else ""
            writer.writerow([name,t["n"],int(s["passed"]),int(s["fell"]),get("arrival",3),get("seconds",3),
                             get("x"),get("peakTilt"),get("deviation"),get("single"),get("switches"),
                             int(name in published),d.get("max",0),d.get("count",0),t["f32"],ref["f64"],t["f64"]])
    air=trials["sprint-walk"]["air"]
    assert all(v==records["sprint-walk"]["air"][k] for k,v in air.items())
    assert set(differences)<={"tilt"} and maxima.get("tilt",0)<2e-16
    assert set(scores)<={"peakTilt","middleSpeed"} and max(score_max.values(),default=0)<1e-13
    trace=json.loads((root/"steps.log").read_text())
    probe=(root/"angle.log").read_text()
    different,count,absolute=re.search(r"different (\d+) / (\d+) max ([.0-9e+-]+)",probe).groups()
    summary=dict(native=a["native"],chrome=a["chrome"],worker=a["engine"],
                 fastPath=a["engine"]["fast"],fallbackPath=b["engine"]["fast"],
                 sameResultsOnBothPaths=True,controlTargets=14*total["ticks"],physicsSteps=4*total["ticks"],
                 instrumentedCEvents=events,totals=total,groups=groups,flight=air,
                 differences=dict(f64Counts=differences,f64MaxAbs=maxima,
                                  metricCounts=scores,metricMaxAbs=score_max),
                 atan2Probe=dict(different=int(different),inputs=int(count),maxAbsRad=float(absolute)),
                 stepTest=trace,controllerLineVisits=a["coverage"],
                 csvSHA256=sha256((out/"results.csv").read_bytes()).hexdigest())
    write(out/"verification.json",summary)
    (out/"ticks.json").write_text(json.dumps(ticks,separators=(",",":"))+"\n")
    print(total,summary["differences"])


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audit",type=Path)
    parser.add_argument("out",type=Path)
    args=parser.parse_args()
    report(args.audit,args.out)
