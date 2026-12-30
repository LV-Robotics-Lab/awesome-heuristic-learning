"""Build the automotive bridge with the gallery's stock ARM64 Box2D profile."""
import argparse
import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile

HERE=Path(__file__).resolve().parent
OUT=HERE.parents[1]/"docs/lab/drive"


def build_car(checkout,out):
    filename=HERE.parent/"koriwalker/build.py"
    spec=importlib.util.spec_from_file_location("box_wasm",filename)
    bridge=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(bridge)
    bridge.WORLD=HERE/"bridge.cc"
    with tempfile.TemporaryDirectory() as folder:
        tmp=Path(folder)
        bridge.profile(tmp,False)
        bridge.unpack(tmp,checkout)
        bridge.build(tmp,out/"road.wasm")


def build_camera(out):
    cxx=Path(os.environ["WASI_SDK_PATH"])/"bin/clang++"
    subprocess.run([cxx,"-O3","-ffp-contract=off","-std=c++17","-fno-exceptions","-fno-rtti",
                    "-mexec-model=reactor","-Wl,--strip-all","-Wl,--threads=1",
                    "-Wl,--initial-memory=4194304",HERE/"camera.cc","-o",out/"camera.wasm"],check=True)
    (out/"camera.wasm").chmod(0o644)


if __name__=="__main__":
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument("checkout",type=Path,help="pybox2d repository containing ed9d7b0")
    args.add_argument("--out",type=Path,default=OUT)
    args.add_argument("--part",choices=["all","road","camera"],default="all")
    a=args.parse_args()
    a.out.mkdir(parents=True,exist_ok=True)
    if a.part!="camera":
        build_car(a.checkout,a.out)
    if a.part!="road":
        build_camera(a.out)
