"""Build the G1-WorldBench worker with the MuJoCo 3.3.2 release."""
import argparse
import gzip
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
TOOLS = Path(os.environ.get("MJ_TOOLS", HERE.parent))
OUT = HERE.parents[1] / "docs/lab/g1world/mj332"
sys.path.insert(0, str(TOOLS))
from dishes import build as template

def compile_engine(sdk, deps):
    assert template.PINS[0][:2] == ("mj", "a209134315dda126a714529bfa80f7478902644d")
    template.PINS[0] = ("mj", "1dc5bcb04a51dd1140a2b742353b3446698997f2", *template.PINS[0][2:])
    template.HERE = HERE
    with TemporaryDirectory() as tmp:
        return template.build(Path(sdk).resolve(), Path(deps).resolve(), Path(tmp))

if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("sdk")
    args.add_argument("deps")
    args.add_argument("--write",action="store_true")
    options = args.parse_args()
    for name, data in compile_engine(options.sdk,options.deps).items():
        dst = OUT / name
        if options.write:
            dst.parent.mkdir(parents=True,exist_ok=True)
            dst.write_bytes(data)
        elif name == "engine.bin":
            assert gzip.decompress(dst.read_bytes()) == gzip.decompress(data), name
        else:
            assert dst.read_bytes() == data, name
