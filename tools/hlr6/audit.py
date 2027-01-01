"""Verify the controller source, public traces, shipped copies and probe sites."""
import argparse
import ast
from pathlib import Path
import json
import re
import sys
from source import cases, SITE, SHIPPED, TASKS, sha, COMMIT
from pilot import inputs

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    args = p.parse_args()
    root = args.checkout.resolve()
    published = cases(root)
    raw = (root/"source/camera.py").read_bytes()
    check = json.loads((SITE/"manifest.js").read_text().strip().removeprefix("export default ").removesuffix(";"))
    assert COMMIT == check["commit"] and sha(raw) == check["source"]
    for name, saved in SHIPPED.items():
        origin = (root/name).read_bytes()
        assert (SITE/saved).read_bytes() == origin
        assert check["files"][saved] == [len(origin),sha(origin)]
    with (SITE/"starts.js").open() as f:
        live = json.loads(f.read().split("export const seeds=")[1].strip().removesuffix(";"))
    assert all(published[f"{i+1}-{j}"]["seed"] == v for i,b in enumerate(live) for j,v in enumerate(b))
    assert [len(s) for s in live] == [1000]*7
    paired = inputs(root)
    declarations = (SITE/"pilot.js").read_text()
    data = json.loads(declarations.split("export const pilot=")[1].strip().removesuffix(";"))
    meta = json.loads(declarations.split("export const earlier=")[1].split(";",1)[0])
    archive = (SITE/"r6b.zip").read_bytes()
    older = (root/"tests/r6b/source/camera.py").read_bytes()
    assert archive == (root/"tests/r6b/source/sim/p.zip").read_bytes()
    assert meta == dict(source=sha(older),archive=[len(archive),sha(archive)])
    assert len(data)==216
    for j,(task,seed,extra) in enumerate(data):
        rec=paired[f"b-{j}"]
        assert (TASKS[task], seed, bool(extra))==(rec["task"], rec["seed"], rec["extra"])
    sys.path.insert(0,str(SITE))
    import instrument as bridge
    sources = []
    def compiled(code,name,mode):
        compile(code,name,mode)
        return code
    bridge.compile = compiled
    bridge.exec = lambda text, ns: sources.append(text)
    for program in [raw, older]:
        for flag in [False,True]:
            bridge.compile_policy(program.decode(),{},flag)
    def stops(program):
        return {164,*(int(n) for n in re.findall(r"_(?:pulse|check)\((\d+)",program))}
    sites = stops(sources[1])
    assert sites == stops(sources[3]) and 260 in sites
    guide = set()
    for numbers in re.findall(r"^  note\((\[[\d,]+\]|\d+),",(SITE/"guide.js").read_text(),re.M):
        ns=ast.literal_eval(numbers)
        guide.update(ns if isinstance(ns,list) else [ns])
    assert guide == sites, (sorted(guide-sites),sorted(sites-guide))
    print("Sources",len(SHIPPED),"packed bytes",sum((SITE/x).stat().st_size for x in ("p.zip","loader.py.txt","one.py.txt")))
    print("Published seeds",len(published),"development seeds",len(data),"control stops",len(sites),"camera.py SHA-256",sha(raw))

if __name__=="__main__":
    main()
