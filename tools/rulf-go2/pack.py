"""Create a browser release from the published Rulf lab. All inputs are pinned.

Run this file from a trusted local checkout. It loads the verified research
code to compile the four model files. The policy worker gets only 'program'
and 'starts'. The UI keeps reference scores and trajectory hashes separate.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile

SHA = "f7e7e3c6615a291b92405c715288e6b2d71164eb"
HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / "docs" / "lab" / "rulf-go2"
LICENSES = {"LICENSE": "LICENSE.txt", "NOTICE": "NOTICE.txt",
            "vendor/LICENSE-Unitree.txt": "UNITREE-LICENSE.txt",
            "THIRD_PARTY.md": "THIRD_PARTY.txt"}
DRIVES = ("V20", "V29", "raw")
MODELS = (0, 15, 30, 45)
SCENES = {"A": "rescue", "B": "regression", "C": "holdout"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify(base):
    inputs = json.loads((HERE / "inputs.json").read_bytes())
    assert inputs["commit"] == SHA
    for name, expected in inputs["files"].items():
        if sha((base / name).read_bytes()) != expected:
            raise ValueError("Wrong source " + name)
    return sorted(inputs["files"])


def get_data(root, name):
    return json.loads((root / name).read_bytes())


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"),
                      sort_keys=True, allow_nan=False).encode()


def record(row):
    return [row["passed"], row["history"],
            *[row["metrics"][k] for k in METRICS]]


METRICS = ["forward_mm", "cross_mm", "tilt_mrad", "yaw_mrad",
           "recover_mrad", "stop_mm_s", "fault"]


def datasets(root):
    expected = get_data(root, "verification/expected.json")
    starts = {name: get_data(root, "data/" + filename + ".json")
              for name, filename in SCENES.items()}
    ref = {name: {arm: record(out) for arm, out in expected[scene]["arms"].items()}
           for name, scene in SCENES.items()}
    book = {"metrics": METRICS, "abc": ref, "archive": []}
    pairs = []
    for cohort, n in (("target", 2048), ("natural", 512)):
        with gzip.open(root / "archive37" / (cohort + ".jsonl.gz"), "rt") as f:
            rows = [json.loads(line) for line in f]
        assert len(rows) == n
        for i in range(0, n, 2):
            still, pushed = rows[i:i+2]
            a, b = (r["scene"] for r in (still, pushed))
            assert still["i"] == len(pairs)*2 == pushed["i"]-1
            assert a["push"] == [0, 0] and all(b["push"]) and dict(b,push=a["push"]) == a
            pairs.append(b)
            for row in (still,pushed):
                book["archive"].append([record(row["results"][k]) for k in DRIVES])
    assert len(pairs) == 1280
    for name, row in get_data(root, "render/opening.json").items():
        i = int(name)
        scene = pairs[i//2] if i%2 else dict(pairs[i//2],push=[0.,0.])
        assert scene == row["input"]
        assert book["archive"][i][1] == record(row)
    return {"abc": starts, "pairs": pairs}, book


def compile_model(m, mj):
    import numpy as np
    assert [m.nbody,m.nq,m.nv,m.nu] == [18,19,18,12]
    assert m.opt.timestep == .002
    # Rendering uses the joint origin and axis, independently of simulation.
    assert np.all(m.jnt_pos[1:]==0) and np.all(m.qpos0[7:]==0)
    assert np.all(m.body_quat[:,0]==1) and np.all(m.body_quat[:,1:]==0)
    assert int(m.sensor('imu_quat').adr[0]) == 36
    assert int(m.sensor('imu_gyro').adr[0]) == 40
    with tempfile.TemporaryDirectory() as td:
        f = Path(td)/"go2.mjb"
        mj.mj_saveModel(m, str(f))
        binary = f.read_bytes()
    info = {key: getattr(m, key).tolist() for key in (
        "body_parentid","body_jntadr","body_pos","jnt_axis","jnt_qposadr","actuator_trnid")}
    info["bodies"] = [m.body(k).name for k in range(m.nbody)]
    return binary, info


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout",type=Path)
    parser.add_argument("--output",type=Path,default=WEB)
    parser.add_argument("--visual",type=Path,default=WEB.parent/"go2/gerald/unitree.xml")
    args = parser.parse_args()
    source = args.checkout.resolve()
    files = verify(source)
    import mujoco as mj
    import numpy as np
    assert (mj.__version__,np.__version__) == ("3.15.0","2.2.6")
    sys.path.insert(0,str(source))
    from engine.runtime35 import _terrain
    web=args.output
    web.mkdir(exist_ok=True,parents=True)
    for name, target in LICENSES.items():
        shutil.copyfile(source/name,web/target)
    xml=(source/"vendor/go2.xml").read_bytes()
    assert xml == args.visual.read_bytes()
    pins={"sha":SHA,"unitree":sha(xml),"files":{}}
    def save(name,data):
        raw=gzip.compress(data,compresslevel=9,mtime=0)
        pins["files"][name]=sha(raw)
        (web/name).write_bytes(raw)

    meta=None
    for h in MODELS:
        data,model=compile_model(_terrain(h),mj)
        assert meta is None or meta==model
        meta=model
        save("step-"+str(h)+".bin",data)
    contents={f:(source/f).read_text(encoding="utf-8") for f in files if f.endswith(".py") or
              f in ("data/v10.json","data/selected.json","engine/axes.json","rules/later.json")}
    cases,book=datasets(source)
    save("program.bin",encode(dict(files=contents,model=meta)))
    save("starts.bin",encode(cases))
    save("references.bin",encode(book))
    for name in ["bridge.py","observe.py"]:
        if (web/name).is_file():
            pins["files"][name]=sha((web/name).read_bytes())
    (web/"pin.js").write_text("export const pinned="+json.dumps(pins,indent=2)+";\n",encoding="utf-8")


if __name__=="__main__":
    main()
