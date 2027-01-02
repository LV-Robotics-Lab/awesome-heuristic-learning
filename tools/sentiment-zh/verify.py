"""Check frozen fixtures, generated pairs and every table entry against both originals."""
import ast
import hashlib
import itertools
import json
from pathlib import Path
import subprocess
import sys
from build import build, here, web
upstream = Path(sys.argv[1]).resolve()
build(upstream)
sys.path.insert(0,str(upstream/"src"))
from heuristic_sentiment_zh import classify

def cases():
    parity=ast.parse((upstream/"tests/test_js_parity.py").read_text())
    for node in parity.body:
        if isinstance(node,ast.Assign) and node.targets[0].id=="PARITY_CASES":
            yield from ast.literal_eval(node.value)
    stress=json.loads((upstream/"experiments/stress_cases.json").read_text())["cases"]
    assert len(stress)==6
    for r in stress:yield r["text"]
    yield from ["这次我不满意。","这次我很满意。","还行","房间没那么干净，服务也不好","房间很干净，服务也不错。","服务太差了？！。。。真的。。。"]
    for a,b,c,d in itertools.product(["","但是","虽然","总之","后来"],["服务","位置","房间","设施"],
                                      ["","不","有点","不是","非常"],["好","热情","满意","舒服","干净"]):
        yield "还可以，"+a+b+c+d+"。"
    stop=(upstream/"docs/rules_data.js").read_text().splitlines()
    raw=json.loads(next(x for x in stop if x.startswith('const HL_RAW_RULES = ')).split(' = ',1)[1][:-1])
    for s in raw.splitlines():yield s.split('\t')[0]

labels={0:"negative",1:"positive",-1:"abstain"}
rows=[]
for s in cases():
    v=classify(s)
    rows.append([s,v.label,v.score,v.abstain_reason,[[h.term,h.contribution] for h in v.hits]])
p=subprocess.run(["node",str(here/"verify.mjs"),str(upstream)],check=True,
                 input=json.dumps(rows,ensure_ascii=False).encode(),stdout=subprocess.PIPE)
results=json.loads(p.stdout)
assert len(rows)==10525
results["fixtures"]=[{"input":s,"prediction":labels[v],"score":score,"reason":reason,"matches":len(h)}
                     for s,v,score,reason,h in rows[:28]]
results["upstream"]="ff18cba2ac385da68b6020f4844de269d6f954de"
results["sha256"]={name:hashlib.sha256((upstream/name).read_bytes()).hexdigest() for name in [
    "docs/classifier.js","docs/rules_data.js","src/heuristic_sentiment_zh/classifier.py","src/heuristic_sentiment_zh/rules_data.py",
    "tests/test_js_parity.py","experiments/stress_cases.json"]}
(here/"verified.json").write_text(json.dumps(results,indent=2,ensure_ascii=False)+"\n")
print(results["rows"],results["events"],results["positions"])
