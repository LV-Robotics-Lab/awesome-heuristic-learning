"""Build the G1 port and an independent reference from the upstream C++.
Set up a fresh build directory or reuse objects built by tools/hopper/build.py.
"""
import argparse
from pathlib import Path
import gzip
import hashlib
import json
import subprocess as sp
import sys

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1]/"docs/lab/g1trail"
sys.path.insert(0,str(HERE.parent))
from hopper.build import extract, MJ, CCD

def run():
    p=argparse.ArgumentParser(description=__doc__)
    for k in ("sdk","source","build","work"):
        p.add_argument(k,type=Path)
    p.add_argument("--mujoco",type=Path)
    p.add_argument("--libccd",type=Path)
    args=p.parse_args()
    cc=args.sdk.resolve()/"bin/clang"
    cpp=cc.with_name("clang++")
    b=args.build.resolve()
    b.mkdir(parents=True,exist_ok=True)
    work=args.work.resolve()
    work.mkdir(parents=True,exist_ok=True)
    flags=["-O3","-ffp-contract=off","-fvisibility=hidden","-DNDEBUG","-D_GNU_SOURCE",
           "-D_POSIX_C_SOURCE=200809L","-DMJ_WIDE_HINGES","-Imj/src","-Imj/include","-Iccd/src","-I."]
    if args.mujoco and args.libccd:
        extract(args.mujoco,MJ,b/"mj",["src/engine","include","LICENSE"])
        extract(args.libccd,CCD,b/"ccd",["src","BSD-LICENSE"])
        (b/"ccd/config.h").write_text("#define CCD_DOUBLE\n")
        for source in [*sorted(b.glob("mj/src/engine/*.c")),*sorted(b.glob("ccd/src/*.c")),HERE.parent/"mj36/trig.c"]:
            sp.run([cc,"-std=c11",*flags,"-c",source,"-o",source.stem+".o"],cwd=b,check=True)
    objs=sorted(o for o in b.glob("*.o") if o.name!="world.o")
    assert (b/"trig.o") in objs and (b/"ccd.o") in objs
    common=["-mexec-model=reactor","-Wl,--allow-undefined","-Wl,-z,stack-size=2097152",
            "-Wl,--strip-all","-Wl,--wrap=sin,--wrap=cos"]
    sp.run([cc,"-std=c11",*flags,HERE/"ride.c",*objs,*common,
            "-Wl,--initial-memory=16777216","-o",work/"ride.wasm"],cwd=b,check=True)
    sp.run([cc,"-std=c11",*flags,"-c",HERE/"single.c","-o",work/"single.o"],cwd=b,check=True)
    sp.run([cpp,*flags,"-std=c++17","-fno-rtti","-fno-exceptions","-I"+str(args.source.resolve()),
            "-c",HERE/"oracle.cpp","-o",work/"oracle.o"],cwd=b,check=True)
    sp.run([cpp,"-O3",work/"oracle.o",work/"single.o",*objs,*common,"-Wl,--initial-memory=268435456",
            "-o",work/"oracle.wasm"],cwd=b,check=True)
    for name,path in [("MuJoCo-LICENSE.txt","mj/LICENSE"),("libccd-LICENSE.txt","ccd/BSD-LICENSE")]:
        (WEB/name).write_bytes((b/path).read_bytes())
    module=(work/"ride.wasm").read_bytes()
    (WEB/"engine.bin").write_bytes(gzip.compress(module,mtime=0))
    source=args.source
    def sig(file):
        return hashlib.sha256(file.read_bytes()).hexdigest()
    meta=dict(engine=hashlib.sha256(module).hexdigest(),files={name:sig(source/name) for name in [
        "trail/policy.h","hl/policy.h","trail/sim.cpp","trail/judge.py","trail/compare.py","trail_evidence/frozen3.json"
    ]})
    lines=(HERE/"ride.c").read_text().splitlines()
    # Each number points to the executed statement or computation whose
    # result was recorded. Repeated lines are separate visits to the solver.
    meta["port"]=sig(HERE/"ride.c")
    (WEB/"ride.c.txt").write_bytes((HERE/"ride.c").read_bytes())
    meta["force"]=[[i,lines[i-1].strip()] for i in [358,358,366,358,361,358]]
    meta["ops"]=[[i,lines[i-1].strip()] for i in [619,631,633,637,638,415,195,419,231,293,300,304,315,325,356,368,349,354,358,431,132,122,122,122,122,141,148,644,646,640]]
    (WEB/"code.json").write_text(json.dumps(meta,indent=1)+"\n")
    print(meta["engine"])

if __name__=="__main__":
    run()
