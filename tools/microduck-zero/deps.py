"""Acquire upstream sources for the CPU WebAssembly build, without checking out media."""
import argparse
from pathlib import Path
import subprocess

BATCHES = ("20261230T234034763190Z-77daf784a766", "20261230T234031229339Z-b19b00659053")
# Four archived source files only. No recorded motions or other assets.
HISTORICAL = (
    "143c7228ad47919941f84808bf09e6ff999fc3da1cf8c56755c78b2a6eb9376e",
    "dee6a0936c35fa92d672fb8095e0a27582c3b217c52121d207f7c9b1eca5e950",
    "c5dcb0c3ff8663d152a1b7382ceec9d049c05a5e9757eaf3d2ba38f6b3fa5a66",
    "7cee7510e22681112d85c8cf08b7850c532053b128f14f6587ca2fd1fbe8ec3e",
)

# Same revisions as MuJoCo's 3.4.0 cmake/MujocoDependencies.cmake
DEPS = {
    "mj": ("google-deepmind/mujoco", "e55fff5dea6f1d5dd7963ca52eecc41d05ad0922",
           ["include", "src/cc", "src/engine", "src/thread", "src/user", "src/xml", "cmake"], "LICENSE"),
    "ccd": ("danfis/libccd", "7931e764a19ef6b21b443376c699bbc9c6d4fba8", ["src"], "BSD-LICENSE"),
    "lodepng": ("lvandeve/lodepng", "17d08dd26cac4d63f43af217ebd70318bfb8189c",
                ["lodepng.cpp","lodepng.h"], "LICENSE"),
    "tinyxml2": ("leethomason/tinyxml2", "e6caeae85799003f4ca74ff26ee16a789bc2af48",
                 ["tinyxml2.cpp","tinyxml2.h"], "LICENSE.txt"),
    "tinyobjloader": ("tinyobjloader/tinyobjloader", "1421a10d6ed9742f5b2c1766d22faa6cfbc56248",
                      ["tiny_obj_loader.h"], "LICENSE"),
    "qhull": ("qhull/qhull", "62ccc56af071eaa478bef6ed41fd7a55d3bb2d80", ["src/libqhull_r"], "COPYING.txt"),
    "MarchingCubeCpp": ("aparis69/MarchingCubeCpp", "f03a1b3ec29b1d7d865691ca8aea4f1eb2c2873d",
                        ["MC.h"], "README.md"),
    "tmd": ("InteractiveComputerGraphics/TriangleMeshDistance", "2cb643de1436e1ba8e2be49b07ec5491ac604457",
            ["TriangleMeshDistance/include"], "LICENSE"),
}


def fetch(sources, name, repo, rev, paths):
    dest = sources / name
    dest.mkdir(parents=True, exist_ok=True)
    git = ["git","-C",str(dest)]
    if not (dest/".git").exists():
        subprocess.run([*git,"init","-q"],check=True)
        subprocess.run([*git,"remote","add","origin","https://github.com/"+repo+".git"],check=True)
        subprocess.run([*git,"config","remote.origin.promisor","true"],check=True)
        subprocess.run([*git,"config","remote.origin.partialclonefilter","blob:none"],check=True)
        subprocess.run([*git,"sparse-checkout","set","--no-cone","--stdin"],check=True,
                       text=True,input="\n".join("/"+key for key in paths)+"\n")
    if subprocess.run([*git,"diff","--quiet","HEAD","--"],stderr=subprocess.DEVNULL).returncode == 1:
        raise RuntimeError(f"Existing changes in {dest}")
    status = subprocess.run([*git,"rev-parse","--verify","HEAD"],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
    if status.returncode:
        subprocess.run([*git,"fetch","--quiet","--depth=1","--filter=blob:none","origin",rev],check=True)
        subprocess.run([*git,"checkout","-q","--detach",rev],check=True)
    if subprocess.check_output([*git,"rev-parse","HEAD"]).decode().strip() != rev:
        raise RuntimeError(f"Unexpected revision at {dest}")
    print(name, rev, flush=True)


if __name__ == "__main__":
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument("sources",type=Path,help="New directory for pinned public source checkouts")
    cmd.add_argument("--engine",action="store_true")
    cmd.add_argument("--zero",action="store_true")
    args = cmd.parse_args()
    if not args.zero and not args.engine:
        cmd.error("choose --zero and/or --engine")
    if args.zero:
        from meshes import GOLDEN
        fetch(args.sources, "zero", "nicklelu/MicroduckZero-Lab", GOLDEN, [
            "README.md", "LICENSE", "NOTICE", "THIRD_PARTY.md", "gait_rounds.json", "GUIDE.md", "TUNING.md",
            "components/microduck_zero/zero.c","components/microduck_zero/zero.h",
            *["model/"+name for name in ("LICENSE","robot_walk.xml","scene_walk.xml","assets.sha256")],
            *["training_history/receipts/"+batch for batch in BATCHES],
            *["training_history/batches/"+batch+"/"+name for batch in BATCHES
              for name in ("start.json","end.json","trials.jsonl")],
            *["training_history/objects/"+key[:2]+"/"+key[2:]+".gz" for key in HISTORICAL],
            *["lab/"+f for f in ("__init__.py","experiments.py","history_store.py","policy.py","sim.py",
                                "rounds.py","requirements.txt","fetch_assets.py")],
        ])
    if args.engine:
        for name,(repo,rev,paths,notice) in DEPS.items():
            fetch(args.sources, name, repo, rev, [*paths,notice])
