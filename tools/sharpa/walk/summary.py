"""Compare like-for-like development runs, raw state pairs and extra trials."""
import argparse
import collections
import csv
import json
import statistics
from pathlib import Path


def stats(pairs):
    n = len(pairs)
    if not n:
        return {}
    return dict(n=n, left_pass=sum(a["ok"] for a,b in pairs),
                right_pass=sum(b["ok"] for a,b in pairs),
                verdicts_agree=sum(a["ok"] == b["ok"] for a,b in pairs),
                stop_times_agree=sum(a["steps"] == b["steps"] for a,b in pairs),
                distances_agree_1mm=sum(abs(a["x"]-b["x"]) <= .001 for a,b in pairs),
                max_abs={k: max(abs(a[k]-b[k]) for a,b in pairs) for k in ("x","y","clear","steps")},
                median_net_x_complete=[statistics.median(x) if x else None
                  for x in [[p[j]["x"] for p in pairs if p[j]["steps"] == 10000] for j in (0,1)]])


def group(rows):
    author = [(r["meta"]["author"],r["native"],r["closed"]) for r in rows if r["meta"]["author"]]
    return dict(author_native=stats([(a,n) for a,n,c in author]),
                author_browser=stats([(a,c) for a,n,c in author]),
                native_browser=stats([(r["native"],r["closed"]) for r in rows]))


def summarize(work, out, scalar):
    def read(name):
        return json.loads((work / name).read_bytes())

    plan = read("plan.json")
    out.mkdir(exist_ok=True, parents=True)
    files, archive, calls = [], {}, {}
    all_rows, errors = [], collections.Counter()
    mismatches, total = [], 0
    environment = None
    for meta in plan["items"]:
        key=meta["key"]
        native=read(key+".native.json")
        ch=read(key+(".scalar" if scalar else ".chrome")+".json")
        if not (native["meta"] == meta == ch["meta"] and native["env"] == plan["env"]
                and ch["env"]["reference"] == native["sha256"]):
            raise ValueError("Input mismatch at "+key)
        env = {k:v for k,v in ch["env"].items() if k!="reference"}
        env["solver"] = ch["solver"]
        if environment is not None and env != environment:
            raise ValueError("Browser or implementation changed at "+key)
        environment = env
        ref, old, web = native["native"], meta["author"], ch["closed"]
        if ch["same"]["n"]*10 != ref["steps"] or ch["paired"] != min(web["steps"],ref["steps"])//10 + 1:
            raise ValueError(key)
        row = {k:meta[k] for k in ("key","gait","mu","setting")}
        row["set"] = "extra" if not old else "standard" if meta["mu"] == 1 else "development"
        for tag, data in (("author",old),("native",ref),("browser",web)):
            for name in ("ok","steps","reason","x","y","dy","first","second","clear","slip","flight"):
                # Upstream logs split a partial run at its own midpoint. These
                # aren't the 5-second comparison values and are left blank.
                value=data[name] if data else None
                if name in ("first","second") and data and data["steps"]<10000:
                    value=None
                row[tag+"_"+name]=int(value) if isinstance(value, bool) else value
        row["browser_result"] = web["result"]
        row["browser_min_total_tip_N"] = web["minLoad"]
        row["browser_first_gap_tick"] = web["firstGap"]
        row["browser_anchor_fraction"] = web["anchor"]
        row["browser_visits"] = ch["visits"]
        row["paired_samples"] = ch["paired"]
        row["first_pose_delta_above_1e-8"] = ch["firstPose"]
        row["first_target_delta_above_1e-8"] = ch["firstCommand"]
        for k,v in ch["same"].items():
            row["matched_"+k]=v
        for k,v in ch["error"].items():
            row["rollout_max_"+k]=v
            errors[k]=max(errors[k],v)
        if "archive" in native:
            archive[key]=dict(native_frames=1+ref["steps"]//10,**native["archive"])
        if (meta["setting"]=="100" and meta["gait"] in ("A1","B0","C0","D1","E2","F3","F7")) or key=="F3_81":
            calls[key]={k:ch[k] for k in ("calls","ops","visits","longest","tail")}
        total+=ch["visits"]
        files.append(dict(native=ref, **ch))
        if (web["ok"] != ref["ok"] or (old and (web["ok"]!=old["ok"] or ref["ok"]!=old["ok"]))):
            mismatches.append(key)
        all_rows.append(row)
    if not all_rows:
        raise ValueError("No completed trials")
    with (out / "comparison.csv").open("w",encoding="utf-8",newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(all_rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(all_rows)
    groups = {"all":files,
              "standard":[r for r in files if r["meta"]["setting"]=="100"],
              "five":[r for r in files if r["meta"]["setting"] in ("80","90","100","110","120")],
              "extra":[r for r in files if r["meta"]["author"] is None]}
    for gait in ("E2","F3","F6","F7"):
        groups[gait+"_grid"]=[r for r in files if r["meta"]["gait"]==gait and r["meta"]["author"]]
    checks={g:group(batch) for g,batch in groups.items()}
    acts = {k:sum(r["same"][k] for r in files) for k in ("n","exact","within")}
    acts["max"] = max(r["same"]["max"] for r in files)
    record=dict(suite=plan["suite"],native=plan["env"],browser=environment,
                comparisons=checks,verdict_mismatches=mismatches,
                same_input=acts,matched_rollout_samples=sum(r["paired"] for r in files),
                max_abs_rollout=errors,operations=total,
                physics_steps=sum(r["closed"]["steps"] for r in files),archive_native=archive)
    for name,data in (("summary",record),("traces",calls)):
        (out / (name+".json")).write_text(json.dumps(data,indent=2,ensure_ascii=False,allow_nan=False)+"\n")
    print(json.dumps({k:v for k,v in record.items() if k not in ("archive_native","comparisons")},indent=2))
    for group_name,metric in checks.items():
        value=metric["native_browser"]
        if value:
            print(group_name,value["n"],value["left_pass"],value["right_pass"],value["verdicts_agree"])
    print("Author archive / native",sum(t["native_frames"]==t["frames"] and max(t["maxabs"].values())==0 for t in archive.values()),len(archive))


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("work",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--scalar",action="store_true")
    args=p.parse_args()
    summarize(args.work,args.output,args.scalar)
