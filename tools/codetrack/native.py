"""Verify the downloaded source and run the publisher's native evaluator.

All output including the local test executables stays in an external private
checkout of CodeTrack. No simulation inputs are downloaded by this script.
"""
import csv
import hashlib
import json
import os
import platform
import subprocess
import sys
from pathlib import Path

import mujoco
import numpy


TOOL = Path(__file__).resolve().parent
ROOT = TOOL.parents[1]
TRACK = Path(sys.argv[1]).resolve()
EIGEN = Path(sys.argv[2]).resolve()
MJ = Path(mujoco.__file__).parent
if TRACK.is_relative_to(ROOT):
    raise ValueError("Use a separate private checkout of CodeTrack.")
if mujoco.__version__ != "4.2.0":
    raise ValueError("Expected MuJoCo 4.2.0")
for k in ("OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[k] = "1"


def check(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("Unexpected input " + str(path))


pins = json.loads((TOOL / "pins.json").read_text())
for path, digest in pins.items():
    check(TRACK / path, digest)
model = TRACK / "external/unitree_mujoco/unitree_robots/g1"
unitree = json.loads((TOOL.parent / "g1recover/pins.json").read_text())
assert unitree["robot"] == "1eb6642e3f3fdfb7fb13a9794fd6a2dd93ea0e7d"
count = 0
for name, digest in unitree["sha256"].items():
    if name.lower().endswith((".xml", ".stl")):
        check((model if name.endswith(".xml") else model / "meshes") / name, digest)
        count += 1
if count != 38:
    raise ValueError("Incorrect number of Unitree files")


def run(*args):
    subprocess.run(list(map(str, args)), check=True, cwd=TRACK)


def build(source, target, shared=False, diagnostic=None):
    cmd = [os.environ.get("CXX", "c++"), "-std=c++17", "-O3", "-DNDEBUG",
           "-Iinclude/codetrack", "-I" + str(EIGEN), source]
    if shared:
        darwin = platform.system() == "Darwin"
        library = "libmujoco.4.2.0.dylib" if darwin else "libmujoco.so.4.2.0"
        cmd.extend(["-fPIC", "-dynamiclib" if darwin else "-shared", "-I" + str(MJ / "include"),
                    MJ / library, "-Wl,-rpath," + str(MJ)])
    if diagnostic is None:
        run(*cmd, "-o", target)
    else:
        # Read the diagnostic translation unit from stdin. Do not install a
        # modified upstream .cpp or overwrite the ordinary simulator.
        position = cmd.index("-")
        cmd[position:position+1] = ["-x", "c++", "-", "-x", "none"]
        subprocess.run([*cmd, "-o", target], cwd=TRACK, input=diagnostic, text=True, check=True)


(TRACK / "build").mkdir(exist_ok=True)
print("Verified CodeTrack inputs, motion and 38 G1 files.", flush=True)
print(platform.platform(), "Python", platform.python_version(), "MuJoCo", mujoco.__version__, "NumPy", numpy.__version__)
run(os.environ.get("CXX", "c++"), "--version")
build("sim/native.cpp", "build/libcodetrack_sim.so", True)
build("tests/test_law.cpp", "build/test_law")
build(TOOL / "compare.cpp", "build/compare")
run(sys.executable, "-B", "tools/make_reference.py")
run("build/test_law", "data/reference/dance1_subject3.txt", "config/dance1_subject3.params")
run(sys.executable, "-B", "sim/run.py", "--gate", "--workers", "1", "--csv", "native.csv")


if "--axis-order" in sys.argv:
    # A separate diagnostic only. The hash-pinned line 48 is the three
    # argument noise-axis constructor. List initialization sequences draws
    # explicitly. Feed the first draw to Z, second to Y, third to X.
    source = (TRACK / "sim/native.cpp").read_text().splitlines(keepends=True)
    source[47] = ("      const std::array<double,3> draws = {uniform(rng), uniform(rng), uniform(rng)}; "
                  "const Eigen::Vector3d axis{draws.at(2), draws.at(1), draws.at(0)};\n")
    diagnostic = TRACK / "build/axis-order.so"
    build("-", diagnostic, True, "".join(source))
    sys.path.insert(0, str(TRACK / "sim"))
    import run as evaluator
    load_library = evaluator.C.CDLL
    evaluator.C.CDLL = lambda unused: load_library(str(diagnostic))
    rows = [evaluator.trial("dance1_subject3", condition, seed)[0]
            for condition in ("noise", "noise_delay20", "random", "all")
            for seed in range(42, 47)]
    with (TRACK / "axis-order.csv").open("w", newline="") as output:
        writer = csv.DictWriter(output, list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print("Additional axis-order diagnostic complete", len(rows))
