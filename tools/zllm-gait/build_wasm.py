"""Build the fixed-clock native branch of zLLM Gait and MuJoCo 3.17.0.

Sources come from Git blobs, including the C called by Native and the plant.
No Zephyr or QEMU binaries are required or embedded.
"""
import argparse
import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess as sp
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "docs/lab/zllm-gait"
PINS = {
    "zllm": "10f2d01cf25f9429ed73275a2faa89aacc8b5723",
    "berkeley": "fc90fedd008b1e56a22e3c5221548d6b24f49707",
    "mujoco": "800a109a4bdd02cb60404d565db4ae16fb04a53b",
    "ccd": "7931e764a19ef6b21b443376c699bbc9c6d4fba8",
    "vqf": "86ba56bdd3158b9b05f9f9fe5596866ba326438c",
}
C = [f"policy/{file}.c" for file in (
    "control", "vision", "navigation", "engine", "body", "foothold",
    "maneuver", "athletics", "servo"
)] + ["electrical/drive.c", "communication/network.c", "communication/frames.c"]
READ = C + [
    "communication/transport.c", "electrical/drive.h", "communication/frames.h",
    "communication/network.h", "communication/link.h", "policy/engine.h",
    "policy/body.h", "policy/walk.h", "policy/vision.h", "firmware/main.c",
    "communication/bridge.py", "experiment.toml", "run.py", "build.py", "design/inertia.py",
    "evaluate.py", "reference/evaluator.py", "reference/__init__.py", "reference/smoothness.py",
    "reference/reference_summary.json", "reference/reference_gait.npz",
    "simulation/terrain.py", "simulation/route.py", "simulation/track.py",
    "simulation/contacts.py", "simulation/sensors.py", "simulation/robot.py",
    "simulation/observe.py", "simulation/camera.py", "simulation/scenery.py",
    "simulation/surfaces.py", "iterations/field10.json", "challenge.py",
]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(repo, key, name):
    return sp.check_output(["git", "-C", repo, "show", PINS[key] + ":" + name])


def payload(files):
    raw = io.BytesIO()
    with zipfile.ZipFile(raw, mode="w") as z:
        for name, data in sorted(files.items()):
            z.writestr(zipfile.ZipInfo(name), data, compress_type=zipfile.ZIP_DEFLATED)
    return raw.getvalue()


def write(path, data, args):
    if args.write:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    elif path.read_bytes() != data:
        raise ValueError(f"Content changed in {path}")


def compile_all(args, root):
    from instrumentation import annotate

    sdk, work, common = args.wasi_sdk, args.work, args.common
    cc = sdk / "bin/clang"
    support = common / "mj315"
    spec = importlib.util.spec_from_file_location("kit", support / "build.py")
    kit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(kit)
    # Use these helpers for extracting blobs and matching the arm64 reduction
    # order. All the dynamics sources and headers here are 3.17.0.
    if not (root / "mj/include/mujoco/mujoco.h").is_file():
        kit.extract(work / "sources/mujoco", PINS["mujoco"], root/"mj",
                    ["src/engine", "include", "LICENSE"])
        kit.extract(args.ccd, PINS["ccd"], root/"ccd", ["src", "BSD-LICENSE"])
        kit.dot_rounding(root)
        (root / "ccd/config.h").write_text("#define CCD_DOUBLE\n")

    out = args.out
    license_dir = out / "licenses"
    objects = []

    def compile_one(src, obj, flags, *, fuse=False, cxx=False, cached=False):
        objects.append(root / obj)
        if args.reuse and cached and (root / obj).is_file():
            return
        cmd = [str(cc) + ("++" if cxx else ""), "-O3", "-fvisibility=hidden",
               f"-ffile-prefix-map={root}=.", f"-ffile-prefix-map={common}=common",
               f"-ffile-prefix-map={HERE}=.", "-DNDEBUG", "-D_GNU_SOURCE",
               "-D_POSIX_C_SOURCE=200809L", "-std=c++17" if cxx else "-std=c17",
               "-DMJ_WIDE_HINGES", "-Imj/src", "-Imj/include", "-Iccd/src", "-I.", *flags]
        if cxx:
            cmd += ["-fno-exceptions", "-fno-rtti"]
        if fuse:
            ir = sp.check_output(cmd + ["-ffp-contract=on", "-S", "-emit-llvm", "-o", "-", src],
                                 cwd=root)
            sp.run([cc, "-O3", "-ffp-contract=off", "-c", "-x", "ir", "-", "-o", obj],
                   cwd=root, check=True, input=ir.replace(b"llvm.fmuladd.", b"llvm.fma."))
        else:
            sp.run(cmd + ["-ffp-contract=off", "-c", src, "-o", obj], cwd=root, check=True)

    for src in [*sorted(root.glob("mj/src/engine/*.c")), *sorted(root.glob("ccd/src/*.c"))]:
        compile_one(src, src.stem + ".o", [], fuse=True, cached=True)
    compile_one(common / "mj36/trig.c", "trig.o", [])
    if args.engine_only:
        return
    files = {name: git(args.zllm, "zllm", "demos/gait/" + name) for name in READ}
    files["ax650x_gateway.h"] = git(args.zllm, "zllm", "src/drivers/ax650x/ax650x_gateway.h")
    manifest = json.loads((work / "build.json").read_text())
    files["inertia.h"] = (work / "inertia.h").read_bytes()
    for name, checksum in manifest["sources"].items():
        if sha(files[name if name == "inertia.h" else "policy/" + name]) != checksum:
            raise ValueError(f"Wrong source for {name}")
    for name in ("vqf.cpp", "vqf.hpp"):
        files[name] = git(args.vqf, "vqf", "vqf/cpp/" + name)
    for name in ("host.c", "eye.c", "attitude.cpp", "probe.h"):
        files["host/" + name] = (HERE / name).read_bytes()
    for name, data in files.items():
        path = root / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_bytes(data)
    table = annotate(root, C + ["host/host.c", "host/eye.c"], args.plain)
    flags = ["-Ipolicy", "-Icommunication", "-Ielectrical", "-I", support, "-I", HERE]
    for name in C:
        compile_one(name, "g_" + Path(name).stem + ".o", flags)
    compile_one("vqf.cpp", "vqf.o", [], cxx=True, fuse=True)
    compile_one(HERE / "attitude.cpp", "attitude.o", [], cxx=True)
    for name in ("host", "eye"):
        compile_one("host/" + name + ".c", name + ".o", flags)
    result = dict(pins=PINS, policy_id=manifest["policy_id"], sources={k: sha(v) for k,v in files.items()},
                  functions=table, wasm={})
    shared = common.parent / "docs/lab"
    notices = {
        "NOTICE.txt": (HERE/"NOTICE.txt").read_bytes(),
        "zLLM-NOTICE.txt": git(args.zllm, "zllm", "NOTICE"),
        "zLLM.txt": git(args.zllm, "zllm", "LICENSE"),
        "Apache-2.0.txt": (root/"mj/LICENSE").read_bytes(),
        "MuJoCo.txt": (root/"mj/LICENSE").read_bytes(),
        "ccd.txt": (root/"ccd/BSD-LICENSE").read_bytes(),
        "Berkeley.txt": git(work/"src/berkeley", "berkeley", "LICENCE"),
        "Reference.md": git(args.zllm, "zllm", "demos/gait/reference/README.md"),
        "VQF.txt": git(args.vqf, "vqf", "LICENSES/MIT.txt"),
        "WASI.txt": (shared/"solve/vendor/WASI-LICENSE.txt").read_bytes(),
        "libcxx.txt": (shared/"vendor/mj330/libcxx-LICENSE.txt").read_bytes(),
    }
    for name, data in notices.items():
        write(license_dir/name, data, args)
    for name in ("world.c", "fused.c", "trig.c"):
        files["host/"+name] = (common/("mj36" if name == "trig.c" else "mj315")/name).read_bytes()
    for name in ("engine.js", "bridge.py", "judge.js", "worker.js"):
        files["browser/"+name] = (OUT/name).read_bytes()
    result["sources"] = {name: sha(data) for name,data in files.items()}
    bundle = payload({**files, **{"licenses/"+k: v for k, v in notices.items()}})
    result["sourcesHash"] = sha(bundle)
    write(out/"source.bin", bundle, args)
    for material in ("scalar","fused"):
        extra = []
        if material == "fused":
            extra = [support / "fused.c", "-msimd128", "-mrelaxed-simd", "-Wl,--wrap=fma"]
        target = root/f"{material}.wasm"
        sp.run([cc, "-O3", *objects, *extra, "-mexec-model=reactor", "-Wl,--allow-undefined",
                "-Wl,-z,stack-size=2097152", "-Wl,--initial-memory=25165824", "-Wl,--strip-all",
                "-Wl,--wrap=sin,--wrap=cos", "-o", target], cwd=root, check=True)
        data = target.read_bytes()
        result["wasm"][material] = sha(data)
        print(material, len(data), result["wasm"][material])
        blob = gzip.compress(data, compresslevel=9, mtime=0)
        path = out / f"{material}.bin"
        if args.write:
            path.write_bytes(blob)
        elif gzip.decompress(path.read_bytes()) != data:
            raise ValueError("Different WASM bytes")
    write(out/"pin.js", ("// Generated by tools/zllm-gait/build_wasm.py\nexport const pin = " +
                           json.dumps(result, indent=2) + ";\n").encode(), args)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for name in ("wasi-sdk","work","ccd","zllm","vqf"):
        p.add_argument("--" + name, required=True, type=lambda x: Path(x).resolve())
    p.add_argument("--common",default=HERE.parent,type=lambda x: Path(x).resolve())
    p.add_argument("--out",default=OUT,type=lambda x: Path(x).resolve())
    p.add_argument("--reuse",type=lambda x: Path(x).resolve(),
                   help="Private incremental build directory for development only")
    for name in ("engine-only","plain","write"):
        p.add_argument("--"+name,action="store_true")
    args = p.parse_args()
    if args.plain and args.out == OUT:
        p.error("Use --out for the uninstrumented test build")
    if args.reuse:
        args.reuse.mkdir(exist_ok=True,parents=True)
        return compile_all(args,args.reuse)
    with tempfile.TemporaryDirectory() as root:
        compile_all(args,Path(root))


if __name__ == "__main__":
    main()
