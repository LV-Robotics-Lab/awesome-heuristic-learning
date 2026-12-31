"""Build only the local Push-T engine. Supply a WASI SDK and the Pymunk release tarball."""

import argparse
import subprocess
import tarfile
import tempfile
from hashlib import sha256
from pathlib import Path

BASE = Path(__file__).resolve().parent
SITE = BASE.parents[1] / "docs/lab/pixel"
URL = "https://files.pythonhosted.org/packages/10/c6/ea45f078e138c133d6c0c00457941bb4bd9554be9a763801f32f3470f426/pymunk-6.11.1.tar.gz"
HASH = "1917849f63e1f699df21d6a1f5d1c250adddbae25e9c124f0bed765154c94ef8"
EXPORTS = [
    "reset_world",
    "clear_world",
    "begin_action",
    "update_velocity",
    "advance_world",
    "measure",
    "coverage",
    "commands",
    "paint",
    "sensor",
]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("sdk", type=Path)
    ap.add_argument("pymunk", type=Path, help=URL)
    ap.add_argument("--out", type=Path, default=SITE / "world.wasm")
    args = ap.parse_args()
    if sha256(args.pymunk.read_bytes()).hexdigest() != HASH:
        raise SystemExit(f"Need {URL} with sha256 {HASH}")
    with tempfile.TemporaryDirectory() as folder:
        with tarfile.open(args.pymunk, "r:gz") as archive:
            archive.extractall(folder, filter="data")
        root = Path(folder) / "pymunk-6.11.1/Chipmunk2D"
        src = sorted(
            f
            for f in (root / "src").glob("*.c")
            if f.stem not in {"cpHastySpace", "cpMarch", "cpPolyline"}
        )
        cmd = [
            args.sdk / "bin/clang",
            "-mexec-model=reactor",
            "-Wl,--strip-all",
            "-Wl,--threads=1",
            "-O3",
            "-DNDEBUG",
            "-DCP_USE_DOUBLES=1",
            "-ffp-contract=off",
            f"-ffile-prefix-map={folder}=.",
            f"-ffile-prefix-map={BASE}=./tools/pixel",
            "-I",
            root / "include",
            *(f"-Wl,--export={name}" for name in EXPORTS),
            BASE / "world.c",
            BASE / "camera.c",
            *src,
            "-o",
            args.out,
        ]
        subprocess.run(cmd, check=True)
    args.out.chmod(0o644)
    print(sha256(args.out.read_bytes()).hexdigest(), args.out)


if __name__ == "__main__":
    main()
