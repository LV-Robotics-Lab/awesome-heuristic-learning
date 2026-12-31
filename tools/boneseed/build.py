"""Compile the original G1 tracker and MuJoCo 3.5.0 to WebAssembly."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import subprocess as sp
import tempfile

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "docs/lab/boneseed"
MUJOCO = "881544c0c58dc2e95fbd132a5ec90b99e012b6f7"
CCD = "7931e764a19ef6b21b443376c699bbc9c6d4fba8"
COMMIT = "5f558cb045074cecb66fefb5e479f73d43122461"
PINS = {
    "demo.py": "4fe9eb3f90d9800fba3dc7fbf4742e59f843a5252c274c2d58828c222db7d683",
    "controller.py": "d1e60a6b2f528a14aa65776dc077738f95c9de7f45905e9ce17a0b2aec1639ba",
    "g1.c": "609c61ee1b9a58176c7044ad6b23840585ade6f2efc127a8528c1d8908afa24d",
    "assets/G1-meshes.zip": "281f15f61ac9a1e7bd16e0997ccfd4bc809bb67755ed92f6d0778e584df5c43f",
}
# Values are taken immediately after the selected line. Branch-only probes
# live inside the same conditional or loop as the operation they observe.
PROBES = {
    3742: "observation.gravity[0], observation.gravity[1], observation.gravity[2]",
    2430: "b->com[0],b->com[1],b->com[2]",
    2435: "e->f[1].q[7],e->f[1].q[10],e->f[1].q[22]",
    2438: "e->shortQ[1][3],e->shortQ[3][3],e->shortQ[5][3]",
    3527: "e.d.com[2],e.d.foot[0].p[2],e.d.foot[1].p[2]",
    3532: "post.a[0],post.a[1],post.a[2]",
    3536: "authority,weight,h->tick",
    3538: "h->react,h->tick,e.duck",
    1766: "dyn.mass[0][0],dyn.mass[1][1],dyn.mass[2][2]",
    1770: "s,feet[s].gap,feet[s].press",
    1772: "s,step[s].swing,step[s].clear",
    1778: "hop.launch,hop.weight,hop.stage",
    1780: "w.offset[0],w.offset[1],w.height",
    1784: "y.error[0],y.error[1],y.activity",
    1794: "desired[3],desired[9],desired[15]",
    1797: "s,mat.b[6],mat.b[7]",
    1801: "z.x[0],z.x[1],z.x[2]",
    1808: "i,tau,y",
    1827: "i,out[i],r[1].q[i+7]",
    3540: "out[3],out[15],out[22]",
    3544: "a,goals[3],goals[9]",
    3550: "out[15],out[18],out[20]",
    3551: "out[15],out[18],out[20]",
    3555: "h->qcmd[3],h->qcmd[9],h->qcmd[15]",
    3743: "target[3],target[9],target[15]",
}


def checksum(data):
    return hashlib.sha256(data).hexdigest()


def controller(folder):
    for name, digest in PINS.items():
        data = (folder / name).read_bytes()
        if checksum(data) != digest:
            raise ValueError(f"Unexpected {name}")
        if not name.startswith("assets/"):
            (OUT / (name + ".txt")).write_bytes(data)
    shutil.copyfile(folder.parent / "LICENSE", OUT / "LICENSE.txt")
    shutil.copyfile(folder / "assets/G1-LICENSE.txt", OUT / "G1-LICENSE.txt")
    return (folder / "g1.c").read_text()


def save(name, data):
    (OUT / name).write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(name, len(data), checksum(data), flush=True)


def build(sdk, mj, ccd, source, tmp):
    cc = sdk / "bin/clang"
    if "#define mjVERSION_HEADER 3005000" not in (mj/"include/mujoco/mujoco.h").read_text():
        raise ValueError("MuJoCo must be 3.5.0")
    for root, ref in ((mj, MUJOCO), (ccd, CCD)):
        if (root / ".git").exists():
            actual = sp.check_output(["git", "-C", root, "rev-parse", "HEAD"], text=True).strip()
            if actual != ref:
                raise ValueError("Use " + ref)
    shutil.copyfile(mj / "LICENSE", OUT / "MuJoCo-LICENSE.txt")
    shutil.copyfile(ccd / "BSD-LICENSE", OUT / "libccd-LICENSE.txt")
    (tmp/"ccd").mkdir(exist_ok=True)
    (tmp/"ccd/config.h").write_text("#define CCD_DOUBLE\n")
    code = source.splitlines(keepends=True)
    for n, expression in PROBES.items():
        code[n-1] += f"observe({n},{expression});\n"
    traced = tmp / "observed.c"
    traced.write_text((HERE / "observe.h").read_text() + "\n" + "".join(code))
    objs = []
    for f in [*sorted((mj/"src/engine").glob("*.c")), *sorted((ccd/"src").glob("*.c")), HERE/"sim.c", traced]:
        obj = tmp / (f.stem + ".o")
        if obj in objs:
            raise ValueError(f.stem)
        opts = [cc, "-std=c11", "-O3", "-ffp-contract=on", "-fno-math-errno", "-fvisibility=hidden",
                "-DNDEBUG", "-D_GNU_SOURCE", "-D_POSIX_C_SOURCE=200809L", "-I", mj/"src",
                "-I", mj/"include", "-I", ccd/"src", "-I", tmp]
        if not obj.exists() or obj.stat().st_mtime < f.stat().st_mtime:
            # arm64 Clang contracts adjacent operations within expressions.
            ir = sp.check_output([*opts, "-S", "-emit-llvm", "-o", "-", f])
            sp.run([cc, "-O3", "-ffp-contract=off", "-c", "-x", "ir", "-", "-o", obj],
                   check=True, input=ir.replace(b"llvm.fmuladd.", b"llvm.fma."))
        objs.append(obj)
    wasm = tmp / "g1.wasm"
    sp.run([cc, "-O3", *objs, "-mexec-model=reactor", "-Wl,--allow-undefined",
            "-Wl,-z,stack-size=2097152", "-Wl,--initial-memory=33554432", "-Wl,--strip-all",
            *(f"-Wl,--export=g1_{f}" for f in ["bytes", "reset", "scale", "step"]), "-o", wasm], check=True)
    save("engine.bin", wasm.read_bytes())


def manifest():
    files = {p.name:checksum(gzip.decompress(p.read_bytes()) if p.suffix==".bin" else p.read_bytes())
             for p in sorted(OUT.iterdir()) if p.suffix==".bin" or p.name in
             ("demo.py.txt", "controller.py.txt", "g1.c.txt", "scene.json")}
    (OUT/"pins.js").write_text("// Generated by tools/boneseed/build.py\nexport const sha='"+COMMIT+
        "';\nexport const files="+json.dumps(files, indent=2)+";\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for arg in ["sdk", "mujoco", "libccd", "tracker"]:
        p.add_argument(arg, type=lambda s: Path(s).resolve())
    p.add_argument("--objects", type=Path)
    args = p.parse_args()
    OUT.mkdir(exist_ok=True, parents=True)
    src = controller(args.tracker)
    with tempfile.TemporaryDirectory() as temp:
        directory = args.objects or Path(temp)
        directory.mkdir(exist_ok=True, parents=True)
        build(args.sdk, args.mujoco, args.libccd, src, directory.resolve())
    manifest()
