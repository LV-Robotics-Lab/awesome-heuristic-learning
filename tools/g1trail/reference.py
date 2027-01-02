"""Invoke the original policy and original referee on every packed start."""
from prepare import inputs, Path, sys, json, np
from trail.native import FIELDS
from trail import judge
from trail.signals import LIGHT_RANGE, PAD_HALF, MIN_PAD_LOAD
import subprocess

def run(root, k, s):
    raw = subprocess.check_output(["node", Path(__file__).with_suffix(".cjs"),root,k])
    receipt = json.loads((root/(k+".hash")).read_text())
    t = np.frombuffer(raw, dtype=[(f,"<f8") for f in FIELDS]).view(np.recarray)
    assert len(t)==receipt["count"]
    if k.startswith("a"):
        signal = np.fromfile(root/(k+".seed"),dtype="<f8")[63]
        threshold, middle = s.obstacles[0][:2]
        target = middle+signal
        out = {"light":float(signal),"target":float(target),"seconds":len(t)*.001}
        for axle, loads in [("front",t.frontwheel),("rear",t.backwheel)]:
            index = int(np.argmax(t[axle+"Station"]>=threshold))
            assert index > 0
            out[axle] = float(t[axle+"Cross"][index])
            out[axle+"_step"] = index
            assert loads[index]>MIN_PAD_LOAD and abs(out[axle]-target)<=PAD_HALF
        out["onset"] = int(np.argmax(t.station>=threshold-LIGHT_RANGE))
        out["reason"] = "paired"
    else:
        out = judge.judge(s,t,receipt["warning"])
    return dict(**receipt,score=out)

if __name__=="__main__":
    folder=Path(sys.argv[1])
    selection = sys.argv[2:]
    for k,s,_,original,_ in sorted(inputs(),key=lambda x: (x[0] not in ("t11","t02","s11","a00","a01"),x[0])):
        if selection and k not in selection: continue
        file=folder/(k+".gold")
        if file.exists():continue
        result=run(folder,k,s)
        text=json.dumps(result,allow_nan=False)
        tmp=file.with_suffix(".tmp")
        tmp.write_text(text)
        tmp.replace(file)
        print(k,result["count"],result["score"]["reason"],original.get("reason","pair"),flush=True)
