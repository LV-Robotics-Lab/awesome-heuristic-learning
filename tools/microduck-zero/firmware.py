"""Compile Zero directly with WASI SDK 35.0. No binary, DSP or voice data from upstream."""
import argparse
import gzip
from hashlib import sha256
import io
import json
import os
from pathlib import Path
import subprocess as sp
import tempfile
from instrument import instrument, DIGEST
from meshes import GOLDEN

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "docs/lab/microduck-zero"
BASE = "components/microduck_zero/"
FILES = ["gait_rounds.json", BASE+"zero.c", BASE+"zero.h",
         *["lab/" + k for k in ("__init__.py", "policy.py", "sim.py", "rounds.py", "experiments.py",
                                  "history_store.py", "requirements.txt")],
         "model/robot_walk.xml", "model/scene_walk.xml", "model/assets.sha256"]


def pack(data):
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, filename="", mode="wb", mtime=0) as out:
        out.write(data)
    return buf.getvalue()


def build(args, root):
    sdk, opt, common = args.sdk, args.opt, args.common
    if not (sdk/"VERSION").read_text().startswith("35.0+m"):
        raise RuntimeError("Expected WASI SDK 35.0")
    # With -O2, WASI clang invokes wasm-opt only if it finds it on PATH.
    # Pin that implicit pass to the Binaryen tool used for Asyncify below.
    env = dict(os.environ, BINARYEN_CORES="1",
               PATH=str(opt.parent)+os.pathsep+os.environ.get("PATH",""))
    def git(path):
        return sp.check_output(["git","-C",str(args.source),"show",GOLDEN+":"+path])
    def encode(d):
        return json.dumps(d,separators=(",", ":"),ensure_ascii=False).encode()
    def save(name, data):
        p = args.out/name
        if args.write:
            p.parent.mkdir(parents=True,exist_ok=True)
            p.write_bytes(data)
        elif p.read_bytes() != data:
            raise RuntimeError("Unexpected artifact " + name)
    payload = {name:git(name).decode() for name in FILES}
    raw = payload[BASE+"zero.c"].encode()
    assert sha256(raw).hexdigest() == DIGEST
    traced, sites = instrument(raw)
    for file in ("LICENSE","NOTICE","THIRD_PARTY.md","model/LICENSE"):
        save(file,git(file))
    save("WASI-LICENSE.txt",(common.parent/"docs/lab/solve/vendor/WASI-LICENSE.txt").read_bytes())
    (root/"zero.h").write_text(payload[BASE+"zero.h"])
    (root/"controller.c").write_bytes((HERE/"controller.c").read_bytes())
    # Use the shared scalar sine/cosine and bind azimuth.h to math.atan2.
    wide = (common/"mj36/trig.c").read_text().replace(
        "#ifndef MJ_WIDE_HINGES", "#undef MJ_WIDE_HINGES\n#ifndef MJ_WIDE_HINGES")
    (root/"azimuth.h").write_bytes((HERE/"azimuth.h").read_bytes())
    (root/"trig.c").write_text(wide+'\n#include "azimuth.h"\n')
    payload["tools/azimuth.h"]=(root/"azimuth.h").read_text()
    payload["tools/controller.c"]=(root/"controller.c").read_text()
    payload["tools/world.c"]=(HERE/"world.c").read_text()
    payload["tools/trig.c"]=(root/"trig.c").read_text()
    meta = dict(pin=GOLDEN,files={
        name:sha256(src.encode()).hexdigest() for name,src in payload.items()
    },parts={})
    def part(k, data):
        meta["parts"][k]=dict(size=len(data),sha=sha256(data).hexdigest())
        save(k+".bin",pack(data))
        print(k,len(data),meta["parts"][k]["sha"],flush=True)
    part("source",encode(dict(texts=payload, sites=sites)))
    for stop in (False,True):
        (root/"zero.c").write_bytes(traced if stop else raw)
        flags = ["-std=c99","-pedantic-errors","-Wall","-Wextra","-Werror","-O2",
                 "-ffp-contract=off","-fno-fast-math","-mexec-model=reactor",
                 "-Wl,--strip-all", "-I.","controller.c"]
        if stop: flags+=["-DDEBUG_STOPS"]
        if not args.libc:
            flags+=["trig.c","-DMJ_WIDE_HINGES","-Wl,--wrap=sin,--wrap=cos"]
        sp.run([sdk/"bin/clang", *flags,"-o","zero.wasm"], check=True, cwd=root, env=env)
        wasm=(root/"zero.wasm").read_bytes()
        if stop:
            sp.run([opt,"zero.wasm","--enable-bulk-memory","--enable-sign-ext",
                    "--enable-nontrapping-float-to-int","--enable-mutable-globals",
                    "--asyncify","--pass-arg=asyncify-imports@env.stop","-o","pause.wasm"],
                   check=True,cwd=root,env=env)
            wasm=(root/"pause.wasm").read_bytes()
        part("live" if stop else "plain", wasm)
    save("pin.js",b"export const release="+encode(meta)+b";\n")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for name in ("source","sdk","opt"):
        p.add_argument(name,type=lambda x:Path(x).resolve())
    p.add_argument("--write",action="store_true")
    p.add_argument("--libc",action="store_true", help="Comparison build only, use the stock WASI math functions")
    p.add_argument("--common",type=Path,default=HERE.parent,help="Repository tools directory")
    p.add_argument("--out",type=Path,default=OUT)
    args=p.parse_args()
    with tempfile.TemporaryDirectory() as root:
        build(args,Path(root))
