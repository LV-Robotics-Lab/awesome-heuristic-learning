"""Build the original Rust VM, the upstream tests and the stop-enabled Wasm.

Use rustc 1.88.0 with targets for the host machine and wasm32-unknown-unknown.
No plugins, package manager, build scripts or external Rust crates are needed.
Source edits below apply to a temporary copy only. No examples are embedded.
"""
from argparse import ArgumentParser
import gzip
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from pins import ROOT, verify

MODULES = ["base85", "parser", "ir", "binary", "vm"]
CALLS = [
    ("parser", "parse_noe"), ("parser", "parse_cell"), ("base85", "decode"),
    ("parser", "emit_noe"), ("base85", "encode"), ("binary", "encode_binary"),
    ("binary", "decode_binary"), ("vm", "begin_pen"), ("vm", "end_pen"),
    ("vm", "eval_expr"), ("vm", "eval_binary"), ("vm", "eval_unary"),
    ("ir", "decode_row"), ("ir", "topology_digest"), ("ir", "behavioral_digest"),
    ("vm", "eval_traced"), ("ir", "patch_cell"),
]
FLAGS = ["--edition=2021", "-C", "codegen-units=1", "-C", "panic=abort", "-C", "opt-level=s"]


def split_vm(src):
    """Make a resumable copy using the literal statements on both sides of r6.

    The Module remains in the owning Panel. All other EvalCtx fields, including
    the fuel counter and registers, move together across the one inspection stop.
    The original eval_traced function stays available for an independent check.
    """
    a = src.index("        if inputs.len()")
    b = src.index("        let output = ctx.eval_expr(&module.output)?;", a)
    c = src.index("\n    }\n\n    /// Fast execution entry", b)
    fields = src.split("struct EvalCtx<'a> {\n    module: &'a Module,\n")[1].split("}")[0]
    names = [line.strip().split(":")[0] for line in fields.strip().splitlines()]
    assert names == ["regs", "loop_vars", "active_loop_depth", "fuel_used",
                     "fuel_limit", "branch_true", "branch_false", "cell_stats"]
    save = ", ".join(f"{key}: ctx.{key}" for key in names)
    resume = ", ".join(f"{key}: self.{key}" for key in names)
    return src + f"""
pub(crate) struct PenRun {{
{fields}
}}
impl NoesisVm {{
    pub(crate) fn begin_pen(&self, module: &Module, inputs: &[f64]) -> Result<PenRun, VmError> {{
{src[a:b]}
        Ok(PenRun{{ {save} }})
    }}
}}
impl PenRun {{
    pub(crate) fn phase(&self) -> f64 {{self.regs[6].as_scalar().unwrap()}}
    pub(crate) fn end_pen(self, module: &Module) -> Result<(Value, ExecTrace), VmError> {{
        let mut ctx = EvalCtx{{module, {resume}}};
{src[b:c]}
    }}
}}
"""


def observe(module, src):
    if module == "vm":
        src = split_vm(src)
        marker = "self.cell_stats[cell_pos].row_hits[row] += 1;"
        assert src.count(marker) == 1
        src = src.replace(marker, marker + "\n                crate::mark(128+row as u8);")
    for code, (section, name) in enumerate(CALLS, 1):
        if module == section:
            pat = r"\bfn " + name + r"\([^{}]*\)[^{}]*\{"
            body = f"\n    let _pen_frame = crate::enter({code});"
            src, count = re.subn(pat, lambda m: m.group() + body, src)
            assert count == 1, (module, name, count)
    return src


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--native-only", action="store_true")
    args = p.parse_args()
    root, out = args.checkout.resolve(), args.output.resolve()
    verify("noesis", root)
    out.mkdir(exist_ok=True, parents=True)
    rustc = os.environ.get("RUSTC", "rustc")
    version = subprocess.check_output([rustc, "-V"], text=True).strip()

    def run(*command, cwd=None):
        subprocess.run(list(map(str, command)), check=True, cwd=cwd)

    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        shutil.copyfile(ROOT / "panel.rs", work / "panel.rs")
        for m in MODULES:
            shutil.copyfile(root / f"src/{m}.rs", work / f"{m}.rs")
        code = [rustc, "--edition=2021", "--crate-name", "noesis", "-C", "codegen-units=1"]
        lib = out / "libnoesis.rlib"
        suite = out / "parity"
        run(*code, "--crate-type", "rlib", "panel.rs", "-o", lib, cwd=work)
        run(rustc, "--edition=2021", "--test", "tests/pen_spin_parity.rs", "--extern", f"noesis={lib}",
            "-C", "codegen-units=1", "-o", suite, cwd=root)
        run(suite, "--test-threads=1", cwd=root)
        host = "libpen.dylib" if sys.platform == "darwin" else "libpen.so"
        run(rustc, *FLAGS, "--crate-type", "cdylib", "panel.rs", "-o", out / host, cwd=work)
        if args.native_only:
            return
        for m in MODULES:
            dest = work / f"{m}.rs"
            dest.write_text(observe(m, dest.read_text()))
        wasm = out / "vm.wasm"
        run(rustc, *FLAGS, "--crate-type", "cdylib", "--target", "wasm32-unknown-unknown",
            "-C", "link-arg=--threads=1", "-C", "strip=symbols", "-C", "lto=fat",
            "--remap-path-prefix", f"{work}=/pen", "--cfg", "stops", "panel.rs", "-o", wasm, cwd=work)
        blob = wasm.read_bytes()
        (out / "vm.bin").write_bytes(gzip.compress(blob, compresslevel=9, mtime=0))
        meta = dict(version=version, size=len(blob), sha256=sha256(blob).hexdigest(),
                    names=[""]+[f"{a}::{b}" for a, b in CALLS])
        (out / "vm.js").write_text("// Generated by tools/pen/paired/build_noe.py.\nexport const vm="
                                   + json.dumps(meta, separators=(",", ":")) + ";\n")
        print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
