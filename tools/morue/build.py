#!/usr/bin/env python3
"""Rebuild the AGPL-3.0-only Morue WebAssembly component and native reference."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
SRC = HERE / "upstream/src"
SITE = HERE.parent.parent / "docs/lab/morue"
RUST = os.environ.get("RUST", "rustc")
CONFIG = ["--edition", "2021", "-C", "codegen-units=1", "-C", "opt-level=3", "-C", "panic=abort"]
VERSIONS = {
    "base": ("8f609a2c63f020c16095bbc382f37342d64406d4", "8127c8d3f3d754883bb2cf24484e7385de6ef610d061e3e2bda35c0e544988a9"),
    "king": ("f60645030fc2de919411293ace2fe22cad4b6195", "8cf238d1365b0ba414c661acbf6f6ae6aa60c5fdcd6e4671476ebb592daf9dbb"),
    "eval": ("e02ab9e170bdb537de63a43836293e1926ab5b24", "9195fbcbe6c9943f35bb8f93f137f8ff688a77dfd9eaa28b0f5672d38a1494a8"),
}

def run(args, **kwargs):
    subprocess.run(args, check=True, **kwargs)

def once(s, a, b):
    assert s.count(a) == 1, (a, s.count(a))
    return s.replace(a, b)

def observe_search(s):
    # Record the exact caller and child for each frame of the first static evaluation.
    lines = s.splitlines(keepends=True)
    for num in (190,228,269,297,402):
        target = lines[num-1]
        assert "self.negamax(" in target or "self.quiescence(" in target
        step = 'Some(m)' if '&child' in target else 'None'
        lines[num-1] = f"            crate::sample::edge({step},{num});\n" + target
    s = ''.join(lines)
    s = once(s, "let mut alpha = -INF;\n        for m in moves {",
             "let mut alpha = -INF;\n        for m in moves {\n            crate::sample::start();\n            let before = alpha;")
    s = once(s, "alpha = score;\n            }\n        }\n        if let Some((m, score)) = best",
             "alpha = score;\n            }\n            crate::sample::finish(depth,m,before,score,better,best,self.nodes);\n        }\n        if let Some((m, score)) = best")
    s = once(s, "if depth == 0 {", "crate::sample::enter(board,ply,false,depth,alpha,beta,self.nodes);\n        if depth == 0 {")
    i = s.index("fn quiescence(")
    return s[:i] + once(s[i:], "let in_check = is_in_check(board);",
                         "crate::sample::enter(board,ply,true,0,alpha,beta,self.nodes);\n        let in_check = is_in_check(board);")

def observe_eval(s):
    if "let phase = game_phase(board);" in s:
        s = once(s, "let phase = game_phase(board);", "let phase = game_phase(board);\n        crate::sample::phase(phase);")
    s, n = re.subn(r'let value =\s+material_value\(p.kind\)', "let material = material_value(p.kind);\n                let value = material", s)
    assert n == 1
    return once(s, "Color::Black => -value,\n                };",
                "Color::Black => -value,\n                };\n                crate::sample::add(square,value,score,material);")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--native", type=Path, help="output path of an uninstrumented reference")
    parser.add_argument("--test", action="store_true", help="run the upstream Rust unit tests")
    parser.add_argument("--no-web", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="morue-") as t:
        root = Path(t)
        shutil.copytree(SRC, root, dirs_exist_ok=True)
        if args.test:
            os.environ["CARGO_PKG_AUTHORS"] = re.search(r'authors = \["(.*?)"\]', (SRC.parent/"Cargo.toml").read_text()).group(1)
            run([RUST, "--edition", "2021", "-C", "codegen-units=1", "-O", "--test", "main.rs", "-o", "tests"], cwd=root)
            run(["./tests", "--test-threads=1", "--include-ignored"], cwd=root)
        source = {"search": (root/"search.rs").read_text()}
        for k, (_, sha) in VERSIONS.items():
            path = root/(k+".rs")
            if k != "eval":
                shutil.copyfile(root/"eval.rs",path)
                run(["patch", "-s", str(path)], cwd=root, stdin=(HERE/(k+".patch")).open("rb"))
            assert hashlib.sha256(path.read_bytes()).hexdigest() == sha
            source[k] = path.read_text()
        for f in ["bridge.rs", "sample.rs"]:
            shutil.copyfile(HERE/f,root/f)
        if args.native:
            run([RUST, *CONFIG, "bridge.rs", "-o", args.native.resolve()], cwd=root)
        if args.no_web:
            return
        for f, raw in source.items():
            (root/(f+".rs")).write_text((observe_search if f=="search" else observe_eval)(raw))
        SITE.mkdir(parents=True,exist_ok=True)
        run([RUST, *CONFIG, "--target", "wasm32-unknown-unknown", "--crate-type", "cdylib",
             "--cfg", "traced", "-C", "strip=symbols", "--remap-path-prefix", f"{t}=.",
             "bridge.rs", "-o", SITE/"engine.wasm"], cwd=root)
        source["board/mod.rs"] = (root/"board/mod.rs").read_text()
        sources = {"src":source, "revisions": {k:rev for k,(rev,_) in VERSIONS.items()}}
        (SITE/"source.json").write_text(json.dumps(sources,separators=(",",":"))+"\n")
        dst = SITE/"engine.wasm"
        dst.chmod(0o644)
        sha = hashlib.sha256(dst.read_bytes()).hexdigest()
        loader = SITE/"engine.js"
        new, n = re.subn("const sha='[0-9a-f]{64}'", "const sha='"+sha+"'", loader.read_text())
        assert n == 1
        loader.write_text(new)
        print("sha256",sha)

if __name__ == "__main__":
    main()
