"""Reproduce tools/mj36's solver with pose exports and an opt-in wide-angle path."""
import argparse
import re
import runpy
from pathlib import Path
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def expose_range(source):
    """Use both existing rounding paths without editing the shared sources."""
    branch = r"#ifdef MJ_WIDE_HINGES\n([^\n]*)\n#else\n([^\n]*)\n#endif"
    def select(m):
        return ("  if (pp_wide) {\n  " + m[1] + "\n  } else {\n  " + m[2] + "\n  }")
    source,n = re.subn(branch,select,source)
    assert n == 2
    decl = ('#ifdef MJ_WIDE_HINGES\n#define pp_wide 1\n#else\nstatic int pp_wide;\n'
            '__attribute__((export_name("wide_angles"))) void set_pp_range(int x) { pp_wide=x; }\n#endif\n')
    return decl + source


def build(sdk, mujoco, ccd, recipe, dst):
    common = runpy.run_path(str(recipe / 'build.py'))
    with tempfile.TemporaryDirectory() as tmp:
        home = Path(tmp)
        bridge = home / "mj36"
        bridge.mkdir()
        (home / "mj315").mkdir()
        for name in ["world.c", "trig.c", "plan.c", "../mj315/fused.c"]:
            (bridge / name).write_bytes((recipe / name).read_bytes())
        trig = bridge/"trig.c"
        trig.write_text(expose_range(trig.read_text()))
        with (bridge / "world.c").open("ab") as handle:
            handle.write(b"\n" + (HERE / "fields.c").read_bytes())
        # Use the gallery recipe unchanged, redirecting all of its generated
        # files, assembly and object files into this private build directory.
        build_fn = common["build"]
        build_fn.__globals__.update(HERE=bridge, OUT=home)
        build_fn(sdk.resolve() / "bin/clang", mujoco.resolve(), ccd.resolve(), home)
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes((home / "engine.bin").read_bytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("sdk", type=Path)
    parser.add_argument("mj", type=Path)
    parser.add_argument("ccd", type=Path)
    parser.add_argument("--recipe", type=Path, default=HERE.parent / "mj36")
    parser.add_argument("--out", type=Path, default=ROOT / "docs/lab/promptpo/solver.bin")
    args = parser.parse_args()
    build(args.sdk, args.mj, args.ccd, args.recipe, args.out)
