"""Run unmodified OCR on the same images as browser.mjs and compare decisions."""
import argparse
import base64
import collections
import hashlib
import json
import platform
import sys
import warnings
from pathlib import Path
from published import published
from manifest import check_sources, generate, PINS, STAGE, COMMIT, SPACE

parser = argparse.ArgumentParser()
parser.add_argument("upstream",type=Path)
parser.add_argument("examples",type=Path)
parser.add_argument("work",type=Path)
parser.add_argument("--lab",type=Path,default=Path(__file__).resolve().parents[2]/"docs/lab")
parser.add_argument("--report",type=Path)
args = parser.parse_args()
src, examples, work = args.upstream.resolve(), args.examples, args.work
check_sources(src)
if any(p.name not in {*PINS["remote"],"results"} or p.is_symlink() for p in src.iterdir()):
    raise ValueError("Use the dedicated source directory produced by provision.py")
sys.dont_write_bytecode = True
pins = generate(src,args.lab)
if pins != (STAGE/"pins.js").read_text():
    raise ValueError("Unexpected runtime digest manifest")
for name in ["page2.png","page3.png","crop1.png","crop2.png","crop3.png"]:
    digest=hashlib.sha256((examples/name).read_bytes()).hexdigest()
    if not any(('"%s":'%name) in line and digest in line for line in pins.splitlines()):
        raise ValueError("Unexpected Space sample " + name)
# Import third-party packages before the verified source directory is added.
import PIL, PIL.Image, PIL.ImageFont, PIL.ImageOps
import numpy as np
import cv2
sys.path.insert(0,str(src))
import ocr, detect, read
sys.path.pop(0)
for module in ("ocr","detect","read","glyph","train","crop"):
    assert Path(sys.modules[module].__file__).resolve()==src/(module+".py")

chrome = json.loads((work/"frames.json").read_bytes())
fallback = json.loads((work/"await.json").read_bytes())
assert chrome["cases"]==fallback["cases"]
engine = ocr.OCR()
monitor = sys.monitoring
monitor.use_tool_id(3, "compare decoder")
shapes = collections.Counter()


def collect(code, line):
    # Immediately after assigning the path proposal and after reversing seq.
    d = sys._getframe(1).f_locals
    if line==125:
        k = d["k"]
        assert np.isfinite(d["feats"][k]).all() and np.isfinite(d["scores"][k]).all()
        index = d["scores"][k].argmax()
        char = d["abc"][d["ids"][k,index]]
        trace.append((d["i"], d["j"], char, float(d["best"][k]), d["v"], d["feats"][k]))
        shapes[d["feats"].shape[1]]+=1
    elif line==132:
        paths.append([list(d["edges"][k][:2]) for k in d["seq"]])


monitor.register_callback(3,monitor.events.LINE,collect)
monitor.set_local_events(3,read.decode.__code__,monitor.events.LINE)
cases=[]
messages=collections.Counter()
for row in chrome["cases"]:
    i,name = row["id"],row["sample"]
    browser = json.loads((work/f"frames-{i}.json").read_bytes())
    other = json.loads((work/f"await-{i}.json").read_bytes())
    assert browser==other, f"Dual browser execution mismatch {i}"
    path = (src/name if name=="demo.png" else examples/name) if name else work/f"{i}.png"
    lang, mode = row["language"], row["mode"]
    trace, paths = [], []
    with warnings.catch_warnings(record=True) as captured:
        warnings.simplefilter("once", RuntimeWarning)
        pixels = ocr.read_image(path)
        assert pixels.dtype==np.uint8
        sample=dict(width=pixels.shape[1],height=pixels.shape[0],sha256=hashlib.sha256(pixels.tobytes()).hexdigest())
        assert browser["input"]==sample
        if mode=="detect":
            blocks,_ = detect.detect(pixels,lang=="cn")
            result = [dict(box=[x,y,x+a.shape[1],y+a.shape[0]]) for x,y,a in blocks]
        else:
            result = engine.read(pixels,one_line=mode=="line",language=lang)
    for warning in captured:
        messages[str(warning.message)]+=1
    same = len(trace)==len(browser["trials"]) and all([a,b]==item[:2] for (a,b,*_),item in zip(trace,browser["trials"]))
    summary = dict(input=name or row["generated"],language=lang,mode=mode,gray=sample,
                   matchingBrowserTraceSHA256=browser["stops"],
                   sha256=hashlib.sha256(path.read_bytes()).hexdigest(),steps=row["operations"],
                   nativeEdges=len(trace),browserEdges=row["trials"],matchingSpans=same,
                   matchingPaths=paths==browser["paths"],identicalRecord=result==row["rows"],
                   sameText=[r.get("text") for r in result]==[r.get("text") for r in row["rows"]],
                   sameBoxes=[r["box"] for r in result]==[r["box"] for r in row["rows"]],
                   browserRows=len(row["rows"]), compact=row["compact"])
    if same:
        errors=[0.,0.,0.]
        labels=0
        for (left,right,char,score,trial,f),(_,_,choice,s,v,raw) in zip(trace,browser["trials"]):
            assert len(f)==raw[0]
            delta=np.abs(f-np.frombuffer(base64.b64decode(raw[1]),dtype="<f4"))
            errors=[max(errors[0],float(delta.max())),max(errors[1],abs(score-s)),max(errors[2],abs(trial-v))]
            labels+=int(char==choice)
        summary.update(featureMaxAbs=errors[0],bestMaxAbs=errors[1],proposalMaxAbs=errors[2],matchingBestLabel=labels)
    if not name:
        summary["generatedReading"]=" ".join(r.get("text","") for r in result)
    if not summary["identicalRecord"]:
        summary.update(nativeOutput=result,browserOutput=row["rows"])
    cases.append(summary)
    print(i,mode,lang,len(trace),same,summary["matchingPaths"],summary["identicalRecord"],summary.get("matchingBestLabel"))
monitor.set_local_events(3,read.decode.__code__,0)
release=published(src.parent/"records",chrome["cases"][0]["rows"])
report = dict(release=release,commit=COMMIT,space=SPACE,nativeWarnings=dict(messages),native=dict(python=platform.python_version(),architecture=platform.machine(),
                          numpy=np.__version__,opencv=cv2.__version__,pillow=PIL.__version__),
              browser=chrome["browser"],source=chrome["source"],wasm=chrome["info"],
              cases=len(cases),sameGrayscaleInputs=len(cases),browserSteps=sum(c["steps"] for c in cases),
              nativeDescriptors=dict(shapes),exactRecords=sum(int(c["identicalRecord"]) for c in cases),
              sameText=sum(int(c["sameText"]) for c in cases),
              sameBoxes=sum(int(c["sameBoxes"]) for c in cases),
              samePathLists=sum(int(c["matchingPaths"]) for c in cases),
              comparedSpans=sum(c["nativeEdges"] for c in cases if c["matchingSpans"]),
              sameTopClass=sum(c.get("matchingBestLabel",0) for c in cases),
              portableParity=True,finiteNativeFeaturesAndScores=True,results=cases)
print({k:report[k] for k in ("cases","browserSteps","nativeDescriptors","exactRecords","sameText","sameBoxes","samePathLists")})
target = args.report or work/"check.json"
target.write_text(json.dumps(report,ensure_ascii=False,indent=2,allow_nan=False)+"\n",encoding="utf-8")
