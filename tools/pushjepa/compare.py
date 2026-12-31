"""Compare verified archives, native repeats and independently closed browser loops."""
from pathlib import Path
import json,csv,math,zipfile
from argparse import ArgumentParser
from sources import obtain,MANIFEST,UI

def vector(a,b):
    if a is None or b is None:
        return None
    if isinstance(a,list):
        return max(vector(u,v) for u,v in zip(a,b,strict=True)) if a else 0.
    return abs(float(a)-float(b))

def pose_delta(a,b):
    rows=list(zip(a,b,strict=True))
    return dict(max_xy_mm=max(math.dist(v[:2],w[:2]) for v,w in rows),
                max_angle_deg=max(abs(math.degrees(math.remainder(v[2]-w[2],math.tau))) for v,w in rows))

def action(mv):
    return [mv["i"],*mv['start'],*mv['end']]

def first(obj):
    return obj[0] if obj else None

def same(a,b):
    n=0
    for l,r in zip(a,b):
        if l!=r:break
        n+=1
    return n

def status(r):
    return dict(reason=r["reason"],success=r["success"],pushes=r["pushes"],seconds=r["seconds"],
        worst_mm=max(r["mm"]),worst_yaw_deg=max(r["deg"]),hold=r["hold"],
        contacts=r['tip_contact_steps'])

def closed(ref,run):
    a,b=ref['actions'],run['actions']
    native,web=first(ref["measurements"]),first(run["measurements"])
    stats=dict(same_letter_prefix=same([x["i"] for x in a],[x["i"] for x in b]),
        first_observation=pose_delta(native["observed"],web["observed"]) if native and web else None,
        first_same_letter=a[0]["i"]==b[0]["i"] if a and b else None,
        first_max_pin_mm=vector(action(a[0])[1:],action(b[0])[1:]) if a and b else None)
    if "masks" in ref:
        stats['identical_mask_prefix']=same([v["mask"] for v in ref["masks"]],[v["mask"] for v in run["masks"]])
    return stats

def release(root,seed,mode):
    if seed==42 and mode=='main':
        arc,folder='records','demo'
    elif 10000<=seed<10050 and mode in ('main','direct'):
        arc,folder='records',mode
    elif 20000<=seed<20020 and mode in ('main','stress'):
        arc,folder='records','nominal' if mode=='main' else 'stress'
    elif 30000<=seed<30050 and mode in ('raw','level','stress-raw','stress-level'):
        arc,folder='depth',('image-stress/' if '-' in mode else 'image/')+mode.split('-')[-1]
    else:
        return None,None
    with zipfile.ZipFile(root/f'evidence/{arc}.zip') as z:
        prefix=folder.split('/')[0]
        recorded=json.loads(z.read(f"{prefix}/config.json"))
        repeat=f"{prefix}/repeat_config.json"
        check=json.loads(z.read(repeat)) if repeat in z.namelist() else recorded
        assert check['primitives']==recorded['primitives']
        for k in ('sim.py','vision.py','primitives.py','arm.py','policy.py','letters.py','evaluate.py'):
            assert check['sha256'][k]==MANIFEST['files'][k]['sha256'],k
        if arc=="depth":
            assert check["depth_experiment_sha256"]==MANIFEST["files"]["experiments/depth.py"]["sha256"]
        info=dict(recorded=recorded["commit"],checked=check["commit"],library=check['primitives'])
        return json.loads(z.read(f"{folder}/{seed}.json")),info

def compare(root,key,n,b,published):
    assert n["commit"]==b["commit"]==MANIFEST["commit"]
    assert n["seed"]==b["seed"] and n["mode"]==b["mode"]
    assert n["physics"]==b["physics"]
    assert vector(n["initial"],b["initial"])<1e-10
    orig,versions=release(root,n['seed'],n['mode'])
    a=n["actions"]
    native=first(n["measurements"])
    data=dict(seed=n["seed"],mode=n["mode"],release=None,native=status(n),chrome=status(b))
    if orig:
        assert vector(n["initial"],orig["initial"])<1e-10
        assert vector(orig["physics"]["mass_g"],n["physics"]["mass_g"])<1e-8
        data['release']=status(orig)
        if key in published:
            assert all(data["release"][k]==v for k,v in published[key].items()),key
        data['release_to_native']=closed(orig,n)
        data['release_to_chrome']=closed(orig,b)
    r=b["same_image"]
    assert n["masks"][0]["mask"]==r["mask"]
    chk=dict(mask_identical=True,error=r.get("error"))
    if native and "observed" in r:
        chk.update(pose_delta(native["observed"],r["observed"]))
        if a and "move" in r:
            ctrl=n["controls"][1]
            chk.update(same_letter=r["move"][0]==a[0]["i"],
                max_pin_mm=vector(r["move"][1:],action(a[0])[1:]),
                same_duration=ctrl["n"]==r["control"][0],max_ctrl_rad=vector(
                  [ctrl["first"],ctrl["mid"],ctrl["last"]],r["control"][1:]))
    data.update(same_input=chk,camera=b["depth_pair"],native_to_chrome=closed(n,b))
    return data,versions

def main():
    p=ArgumentParser(description=__doc__)
    for k in ("source","native","chrome","output"):p.add_argument(k,type=Path)
    args=p.parse_args()
    root=obtain(args.source)
    published={}
    for k in ("scores","depth"):
        for row in csv.DictReader((root/("evidence/"+k+".csv")).read_text().splitlines()):
            if k=="scores":
                mode=dict(main="main",direct="direct",nominal="main",stress="stress").get(row["condition"])
                pushes=int(row["pushes_started_or_replay_completed"])
            else:
                if row["run"] not in ("image","image-stress"):continue
                mode=("stress-" if row["run"]=="image-stress" else "")+row["mode"]
                pushes=int(row["pushes"])
            if mode:published[row["seed"]+"-"+mode]=dict(success=row["success"]=="1",reason=row["reason"],pushes=pushes)
    rows=[]
    versions=[]
    for f in sorted(args.chrome.glob("*.json")):
        n=json.loads((args.native/f.name).read_text())
        b=json.loads(f.read_text())
        result,meta=compare(root,f.stem,n,b,published)
        rows.append(result)
        if meta is not None and meta not in versions:versions.append(meta)
    assert rows
    lib=json.loads((UI/"scene.json").read_text())["library"]
    stats=dict(revision=MANIFEST["commit"],native=n["runtime"],chrome=b["runtime"],
               libraries=dict(native_and_chrome={v['glyph']:v['sha256'] for v in lib},published=versions),rows=rows)
    args.output.write_text(json.dumps(stats,ensure_ascii=False,allow_nan=False,indent=2)+"\n")
    print("Verified",len(rows),"cases")
if __name__=="__main__":
    main()
