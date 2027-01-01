"""Join published, native and browser trials by immutable task, seed and offset."""
import argparse
from collections import Counter
import csv
import json
import math
from pathlib import Path
from source import cases, COMMIT, TASKS, sha


def read(path):
    table = {}
    with path.open() as log:
        for line in log:
            if not line.strip():
                continue
            row = json.loads(line)
            key = row["case"]
            if key in table:
                raise ValueError(f"Repeated trial {key} in {path}")
            table[key] = row
    return table


def requests(row):
    return [(x["tick"], x["view"]) for x in row["trace"]]


def guard(a,b,browser=False):
    assert (a["task"],a["seed"],a["extra"]) == (b["task"],b["seed"],b["extra"])
    assert b["seed"] == b["result"]["seed"]
    assert type(b["result"]["passed"]) is bool
    assert b["steps"] == round(500*b["result"]["seconds"])
    ids = requests(b)
    assert ids[0] == (0,0) and all(0 <= k < b["steps"] and v in range(6) for k,v in ids)
    assert all(k <= m for (k,_),(m,_) in zip(ids,ids[1:]))
    for digest in [b["phase_sha256"],b["command_sha256"],*(f["sha256"] for f in b["trace"])]:
        assert len(bytes.fromhex(digest))==32
    if browser:
        assert b["probe"] and not b["flipped"] and b["sight"]=="live"
        assert b["samples"] in (0,1,2,4) and b["predicted"] >= b["steps"]
        assert sum(b["batches"]) == b["predicted"]
        assert all(k >= 6 for k in b["batches"])
        assert all(math.isfinite(x) for x in b["q"])


def signed(data):
    # Aggregate digests preserve order without distributing RGB or commands.
    def fingerprint(row):
        return dict(camera=row["trace"],commands=row["command_sha256"],
                    phase=row["phase_sha256"],result=row["result"],steps=row["steps"])
    return sha(json.dumps([fingerprint(x) for x in data],
                          sort_keys=True, separators=(",",":")).encode())


def match(a,b):
    return dict(verdict=a["result"]["passed"]==b["result"]["passed"],
                steps=a["steps"]==b["steps"],
                phase=a["phase_sha256"]==b["phase_sha256"],
                schedule=requests(a)==requests(b),
                rgb=a["trace"]==b["trace"],
                ctrl=a["command_sha256"]==b["command_sha256"],
                score=a["result"]==b["result"])


def pair_stats(rows,b,c):
    flags=[r[b+c] for r in rows]
    count={k:sum(f[k] for f in flags) for k in flags[0]}
    shared=identical=0
    for r in rows:
        views = {(x["tick"],x["view"]):x["sha256"] for x in r[b]["trace"]}
        for x in r[c]["trace"]:
            u=views.get((x["tick"],x["view"]))
            if u is not None:
                shared+=1
                identical+=x["sha256"]==u
    return dict(same=count,matched_frames=shared,exact_frames=identical)


def describe(rows):
    pairs={"published_native":"an","published_chrome":"aw","native_chrome":"nw"}
    engines={"published":"a","native":"n","chrome":"w"}
    return dict(n=len(rows),
        passed={k:sum(r[v]["result"]["passed"] for r in rows) for k,v in engines.items()},
        exposures={k:sum(len(r[v]["trace"]) for r in rows) for k,v in engines.items()},
        steps={k:sum(r[v]["steps"] for r in rows) for k,v in engines.items()},
        pairs={k:pair_stats(rows,*v) for k,v in pairs.items()})


def address(r):
    return "https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout="+r["key"]+"#jepa4993"


def short(r):
    return dict(case=r["key"],task=r["a"]["task"],seed=r["a"]["seed"],
                offset_mm=5*int(r["a"]["extra"]),url=address(r),
                published=r["a"]["result"],native=r["n"]["result"],chrome=r["w"]["result"])


def tabulate(r):
    a,w=r["a"],r["w"]
    x=dict(case=r["key"],group="fresh" if r["fresh"] else "frozen",
           task=a["task"],seed=a["seed"],offset_mm=5*int(a["extra"]))
    for title,label in [("published","a"),("native","n"),("chrome","w")]:
        item=r[label]
        out=item["result"]
        x[title+"_ok"]=int(out["passed"])
        x[title+"_steps"]=item["steps"]
        x[title+"_error_mm"]=out.get("max_error_mm","")
        x[title+"_why"]=out.get("reason","")
    for pair in ("an","aw","nw"):
        for k,b in r[pair].items():
            x[pair+"_"+k]=int(b)
    x["w_exposures"]=" ".join(f"{k}/{v}" for k,v in requests(w))
    x["w_batches"]=" ".join(str(n) for n in w["batches"])
    x["w_push"]=w["result"].get("push_step","")
    x["w_push_mm"]=w["result"].get("push_mm","")
    x["w_corrections"]=len(w["corrected"])
    x["w_replans"]=len(w["approaches"])
    x["url"]=address(r)
    return x


def report(rows):
    frozen=[r for r in rows if not r["fresh"]]
    fresh=[r for r in rows if r["fresh"]]
    changes=[r for r in rows if not r["an"]["verdict"] or not r["aw"]["verdict"]]
    timing=[r for r in rows if not r["an"]["steps"] or not r["aw"]["steps"]]
    misses=[r for r in rows if not all(r[k]["result"]["passed"] for k in "anw")]
    total=describe(rows)
    totals=dict(all=total)
    if frozen:totals["frozen"]=describe(frozen)
    if fresh:totals["fresh"]=describe(fresh)
    groups={}
    for label,sample in [("frozen",frozen),("fresh",fresh)]:
        groups[label]=[]
        for task in TASKS:
            for extra in (False,True):
                cases=[r for r in sample if r["a"]["task"]==task and r["a"]["extra"]==extra]
                if cases:
                    groups[label].append(dict(task=task,offset_mm=5*int(extra),**describe(cases)))
    recovery=[r for r in rows if r["a"]["task"]=="jepa_perturb"]
    stats={}
    for name in ("placed","active"):
        group=[r["w"] for r in recovery if r["w"]["result"].get("push_target")==name]
        stats[name]=dict(count=len(group),approach_repeat=sum(bool(x["approaches"]) for x in group),
                         correction=sum(bool(x["corrected"]) for x in group),
                         fixes=sum(len(x["corrected"]) for x in group))
    return dict(commit=COMMIT,
                versions=dict(chrome=sorted({r["w"]["chrome"] for r in rows}),
                              runtime=sorted({json.dumps(r["w"]["versions"],sort_keys=True) for r in rows}),
                              raster_samples=dict(Counter(r["w"]["samples"] for r in rows))),
                signatures={t:signed([r[k] for r in rows]) for k,t in zip("anw",("published","native","chrome"))},
                totals=totals,by_task=groups,chrome_recovery=stats,misses=[short(r) for r in misses],
                different_verdicts=len(changes),different_lengths=len(timing),
                timing_examples=[short(r) for r in timing[:10]])


def save_json(path,data):
    path.write_text(json.dumps(data,indent=2,ensure_ascii=False,allow_nan=False)+"\n")


def panel(rows):
    """Optional, post-run UI reference. Signed durations, no per-frame values."""
    legend = [None]
    by_case = [0]*7000
    for r in rows:
        values = [r[k]["steps"] * (1 if r[k]["result"]["passed"] else -1) for k in "anw"]
        if values not in legend:
            legend.append(values)
        group, row = map(int, r["key"].split("-"))
        by_case[1000*(group-1)+row] = legend.index(values)
    def pack(obj):
        return json.dumps(obj,separators=(",",":"))
    return ("// For the post-run comparison dialog only. Generated by tools/hlr6/compare.py.\n"
            "// Signed counts of 2 ms steps. Positive means pass. Zero index means not measured.\n"
            "const values="+pack(legend)+";\n"
            "const ids=[\n"+",\n".join(pack(by_case[i:i+100])[1:-1] for i in range(0,7000,100))+"\n];\n"
            "export default (set,row)=>values[ids[(set-1)*1000+row]];\n")


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout",type=Path)
    p.add_argument("native",type=Path)
    p.add_argument("browser",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--panel",type=Path,help="Also write a post-run duration table for the optional comparison dialog")
    p.add_argument("--partial",action="store_true",help="Inspect a partial overlap without claiming the full benchmark")
    opts=p.parse_args()
    public=cases(opts.checkout.resolve())
    native,chrome=map(read,(opts.native,opts.browser))
    assert not ((native.keys()|chrome.keys())-public.keys())
    if not opts.partial:
        assert public.keys()==native.keys()==chrome.keys()
    rows=[]
    for key,a in public.items():
        if key not in native or key not in chrome:
            continue
        n=native[key]
        w=chrome[key]
        guard(a,n)
        guard(a,w,True)
        rows.append(dict(key=key,fresh=key.startswith("7-"),a=a,n=n,w=w,
                         an=match(a,n),aw=match(a,w),nw=match(n,w)))
    if not rows:
        raise ValueError("No jointly tested starts")
    data=report(rows)
    root=opts.output
    root.mkdir(exist_ok=True,parents=True)
    name="partial-" if opts.partial else ""
    save_json(root/(name+"summary.json"),data)
    with (root/(name+"trials.csv")).open("w",newline="") as stream:
        table=csv.DictWriter(stream,list(tabulate(rows[0])),lineterminator="\n")
        table.writeheader()
        table.writerows(tabulate(r) for r in rows)
    if opts.panel:
        opts.panel.write_text(panel(rows))
    print(data["totals"]["all"])
    print("Differing outcomes",data["different_verdicts"],"lengths",data["different_lengths"])
    for x in data["misses"][:20]:
        print(x["case"],x["native"].get("reason"),x["chrome"].get("reason"),x["url"])


if __name__=="__main__":
    main()
