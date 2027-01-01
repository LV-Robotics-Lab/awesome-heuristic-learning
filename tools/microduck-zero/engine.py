"""Compile a standalone, double-precision MuJoCo 3.4.0 XML and physics module."""
import argparse
import gzip
from hashlib import sha256
import io
import os
from pathlib import Path
import subprocess as sp
import tarfile
import tempfile
from deps import DEPS

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "docs/lab/microduck-zero/mj340"


def extract(repo, rev, dst, paths):
    data = sp.check_output(["git","-C",repo,"archive",rev,"--",*paths])
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:") as bundle:
        bundle.extractall(dst, filter="data")


def align(root, common):
    """Use the same contraction/reduction rules as the native arm64 comparison."""
    from importlib.util import module_from_spec, spec_from_file_location
    src="mj/src/engine/engine_util_blas.c"
    if "arm64_dot_blocks" not in (root/src).read_text():
        spec = spec_from_file_location("kit", common/"mj315/build.py")
        kit = module_from_spec(spec)
        spec.loader.exec_module(kit)
        kit.dot_rounding(root)
    # CGupdateConstraint's Gauss sum also vectorizes on arm64. Its complete
    # groups of eight have separately rounded products, followed by a fused
    # scalar tail. The sum order stays unchanged. See the 3.4.0 build note.
    solver = root/"mj/src/engine/engine_solver.c"
    text = solver.read_text()
    if "int arm64_prefix" not in text:
        a = text.index("  for (int i=0; i < nv; i++) {", text.index("  mjtNum Gauss = 0;"))
        b = text.index("\n  }", a) + 4
        original = text[a:b]
        assert "Gauss += 0.5" in original
        vector = original.replace("i < nv", "i < arm64_prefix").replace(
            "{", "{\n#pragma clang fp contract(off)", 1)
        tail = original.replace("i=0", "i=arm64_prefix")
        solver.write_text(text[:a]+"  int arm64_prefix = nv - nv%8;\n"+vector+"\n"+tail+text[b:])
    (root/"trig.c").write_bytes((common/"mj36/trig.c").read_bytes())
    with (root/"world.c").open("a") as fp:
        fp.write("\nint arm64_dot_blocks=1;\n")


def build(root, args):
    sdk, sources = args.sdk, args.sources
    cc, cpp = sdk / "emcc", sdk / "em++"
    env = dict(os.environ, EMCC_CORES="1", BINARYEN_CORES="1")
    if b"4.0.23" not in sp.check_output([cc,"--version"],env=env):
        raise ValueError("Use Emscripten 4.0.23")
    output = {}
    for name, (repo, rev, paths, notice) in DEPS.items():
        if not (root/name/notice).exists():
            extract(sources/name, rev, root/name, [*paths,notice])
        if name not in ("mj","MarchingCubeCpp"):
            assert rev in (root/"mj/cmake/MujocoDependencies.cmake").read_text()
        title = dict(mj="MuJoCo",ccd="libccd",tmd="TriangleMeshDistance").get(name,name)
        if name=="MarchingCubeCpp":
            # The header-only MC implementation offers the public domain option.
            assert "Public domain" in (root/name/notice).read_text()
        else:
            raw=(root/name/notice).read_text()
            output[title+"-LICENSE.txt"]=("\n".join(s.rstrip() for s in raw.splitlines()).strip()+"\n").encode()

    rt = sdk/"system/lib"
    for name,path in [("Emscripten",sdk/"LICENSE"),("musl",rt/"libc/musl/COPYRIGHT"),
                      *((x,rt/x/"LICENSE.TXT") for x in ("libcxx","libcxxabi","compiler-rt"))]:
        output[name+"-LICENSE.txt"] = path.read_bytes()

    (root/"ccd/config.h").write_text("#define CCD_DOUBLE\n")
    (root/"world.c").write_bytes((HERE/"world.c").read_bytes())
    c = sorted(root.glob("mj/src/engine/*.c"))+[root/"mj/src/user/user_init.c"]
    c += sorted(root.glob("ccd/src/*.c"))+sorted(root.glob("qhull/src/libqhull_r/*.c"))
    cxx = [p for folder in ("engine","thread","user","xml")
           for p in sorted(root.glob("mj/src/"+folder+"/*.cc"))]
    cxx += [root/"lodepng/lodepng.cpp",root/"tinyxml2/tinyxml2.cpp"]
    flags = ["-O3","-ffp-contract=off","-fexceptions","-fvisibility=hidden","-DNDEBUG",
             "-D_POSIX_C_SOURCE=200809L","-D_GNU_SOURCE","-DCCD_STATIC_DEFINE","-I.","-Iccd/src",
             "-Imj/src","-Imj/include","-Ilodepng","-Itinyxml2","-Itinyobjloader",
             "-Iqhull/src/libqhull_r","-IMarchingCubeCpp","-Itmd","-Wno-macro-redefined",
             "-Wno-deprecated-declarations"]
    objects=[]
    link=[]
    if args.arm:
        align(root, args.common)
        link += ["-Wl,--wrap=sin,--wrap=cos,--wrap=fma","-DDUCK_ARM_MATH"]
        c.append(root / "trig.c")
    for f in [*c,*cxx,root/"world.c"]:
        obj=f.stem+".o"
        assert obj not in objects
        objects.append(obj)
        if args.reuse and f.name!="world.c" and (root/obj).is_file(): continue
        cmd = [cc,"-std=c11"] if f.suffix==".c" else [cpp,"-std=c++17"]
        defs=["-DMUJOCO_TINYOBJLOADER_IMPL","-DMC_IMPLEM_ENABLE"] if f.name=="user_mesh.cc" else []
        if args.arm and f.name=="world.c": defs.append("-DDUCK_ARM_MATH")
        print(f.name,flush=True)
        if args.arm and (f.parent.name=="engine" and f.suffix==".c" or f.parent.name=="src" or
                         f.stem in ("user_util","user_mesh","user_objects","user_model")):
            ir=sp.check_output([*cmd,*flags,*defs,"-ffp-contract=on","-S","-emit-llvm",
                                f.relative_to(root),"-o","-"],cwd=root,env=env)
            sp.run([cc,"-O3","-ffp-contract=off","-fexceptions","-c","-x","ir","-","-o",obj],
                   cwd=root,env=env,check=True,input=ir.replace(b"llvm.fmuladd.", b"llvm.fma."))
        else:
            if f.name=="trig.c": defs.append("-DMJ_WIDE_HINGES")
            sp.run([*cmd,*flags,*defs,"-c",f.relative_to(root),"-o",obj],cwd=root,env=env,check=True)
    (root/"post.js").write_text('Module["world"]=wasmExports;Module["heap"]=()=>HEAPU8;\n')
    sp.run([cpp,"-O3","-ffp-contract=off","-fexceptions",*objects,*link,
            "-sMODULARIZE=1","-sEXPORT_ES6=1","-sEXPORT_NAME=microPhysics",
            "-sENVIRONMENT=worker,web,node","-sALLOW_MEMORY_GROWTH=1",
            "-sSTACK_SIZE=2097152","-sINITIAL_MEMORY=67108864",
            "-sALLOW_TABLE_GROWTH=1","-sEXPORTED_RUNTIME_METHODS=FS,UTF8ToString,addFunction","--post-js","post.js",
            "-lexports.js","-o","engine.mjs"],cwd=root,env=env,check=True)
    output["engine.js"] = (root/"engine.mjs").read_bytes()
    raw=(root/"engine.wasm").read_bytes()
    packed=io.BytesIO()
    with gzip.GzipFile(fileobj=packed,filename="",mode="wb",mtime=0) as stream: stream.write(raw)
    output["engine.bin"]=packed.getvalue()
    digest=sha256(raw).hexdigest()
    output["stamp.js"]=f"export const sha='{digest}',size={len(raw)};\n".encode()
    print("MuJoCo",len(raw),digest)
    return output


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("sdk",type=lambda x:Path(x).resolve())
    p.add_argument("sources",type=lambda x:Path(x).resolve())
    p.add_argument("--write",action="store_true")
    p.add_argument("--reuse",type=lambda x:Path(x).resolve(),help="Private incremental build directory only")
    p.add_argument("--out",type=Path,default=OUT)
    p.add_argument("--arm",action="store_true")
    p.add_argument("--common",type=Path,default=HERE.parent,help="Path to the shared tools/ directory")
    args=p.parse_args()
    if args.reuse:
        args.reuse.mkdir(exist_ok=True,parents=True)
        artifacts=build(args.reuse,args)
    else:
        with tempfile.TemporaryDirectory() as root:
            artifacts=build(Path(root),args)
    if args.write: args.out.mkdir(parents=True,exist_ok=True)
    for key,data in artifacts.items():
        target=args.out/key
        if args.write: target.write_bytes(data)
        elif target.read_bytes()!=data: raise ValueError("Different file "+key)
