"""Three paired interventions on five published recovery starts.

A disabled exposure is selected from that start's original public schedule.
It is not selected using decisions, outcomes or hidden state at run time.
"""
from argparse import ArgumentParser
import json
from pathlib import Path
import subprocess
from native import execute, environment
from source import cases, HERE

STARTS = ("1-672","1-2","1-3","7-2","7-3")


def read(file):
    return {a["case"]: a for a in map(json.loads,file.open())}


def info(x):
    r = x["result"]
    return dict(passed=r["passed"], reason=r.get("reason"), steps=x["steps"],
                push_step=r.get("push_step"), push_mm=r.get("push_mm"),
                requests=[e["tick"] for e in x["trace"]], phase=x["phase_sha256"], command=x["command_sha256"])


def sight_for(reference):
    step = reference["result"]["push_step"]
    after = next(i+1 for i, f in enumerate(reference["trace"]) if f["tick"] > step)
    assert after in (3,4,5)
    return f"skip-{after}"


def args_for(mode):
    if mode == "flip":
        return ["--swap"]
    if mode == "stale":
        return ["--stale"]
    return ["--skip",mode[-1]]


def run(source,keys,mode,path,ev,url):
    path.mkdir(exist_ok=True,parents=True)
    local = path/("cpu-"+mode+".jsonl")
    saved = read(local) if local.exists() else {}
    with local.open("a") as log:
        for key in keys:
            if key not in saved:
                case = source[key]
                row = {**case, "extra": case["extra"] ^ (mode=="flip")}
                r = execute(ev,row,None,"live" if mode=="flip" else mode)
                log.write(json.dumps({"case":key,**r})+"\n")
                print("native",mode,key,r["steps"],r["result"]["passed"],flush=True)
    w = path/("browser-"+mode+".jsonl")
    subprocess.run(["node", str(HERE/"browser.mjs"), url, str(w), *args_for(mode), *keys],
                   check=True)
    return read(local),read(w)


def confirm(main,treatment,mode):
    baseline = main["trace"]
    views = treatment["trace"]
    assert main["seed"] == treatment["seed"]
    if mode == "flip":
        assert main["extra"] != treatment["extra"]
        return
    assert main["extra"] == treatment["extra"]
    if mode == "stale":
        assert all(f["sha256"] == baseline[0]["sha256"] for f in views)
        return
    index = int(mode[-1])-1
    assert baseline[:index] == views[:index]
    assert baseline[index]["tick"] == views[index]["tick"]
    assert views[index]["sha256"] == baseline[index-1]["sha256"]
    assert views[index]["sha256"] != baseline[index]["sha256"]


def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("checkout",type=Path)
    p.add_argument("native",type=Path)
    p.add_argument("browser",type=Path)
    p.add_argument("folder",type=Path)
    p.add_argument("preview")
    p.add_argument("--save",type=Path,required=True)
    args=p.parse_args()
    root=args.checkout.resolve()
    release=cases(root)
    ev=environment(root)
    cpu=read(args.native)
    chrome=read(args.browser)
    modes={}
    for key in STARTS:
        assert cpu[key]["task"]==chrome[key]["task"]=="jepa_perturb"
        mode=sight_for(release[key])
        assert mode == sight_for(cpu[key]) == sight_for(chrome[key])
        modes.setdefault(mode,[]).append(key)
    modes.update(stale=STARTS,flip=STARTS)
    report={key:dict(seed=cpu[key]["seed"],extra=cpu[key]["extra"],
                     live=dict(native=info(cpu[key]),chrome=info(chrome[key]))) for key in STARTS}
    for mode,keys in modes.items():
        local,web=run(release,keys,mode,args.folder,ev,args.preview)
        assert set(local) == set(web) == set(keys)
        for key in keys:
            confirm(cpu[key],local[key],mode)
            confirm(chrome[key],web[key],mode)
            report[key][mode]=dict(native=info(local[key]),chrome=info(web[key]))
    args.save.write_text(json.dumps(report,indent=2)+"\n")


if __name__=="__main__":
    main()
