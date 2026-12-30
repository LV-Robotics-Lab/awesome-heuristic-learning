"""Extract the pinned single-threaded physics runtime without executing npm scripts."""
import argparse
import base64
import gzip
import hashlib
import io
from pathlib import Path
import tarfile
from urllib.request import urlopen

URL = "https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-4.0.1.tgz"
SHA512 = "vLuwD6biiyo2D2LG1fwpwJUfWSDZhBIr6aUd3AuPJR8P7FAIeSHgofGC+0XgIpZ0vYi0EOyju+Kv7zPJepX7wA=="


def install(output, glue, wasm):
    output.mkdir(exist_ok=True, parents=True)
    note = b"// @mujoco/mujoco 4.0.1. Removed trailing whitespace in this JS file.\n"
    (output / "mujoco.js").write_bytes(note + b"\n".join(line.rstrip() for line in glue.splitlines()) + b"\n")
    b = gzip.compress(wasm, compresslevel=9, mtime=0)
    (output / "mujoco.bin").write_bytes(b[:9] + b"\xff" + b[10:])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path, help="Where to create the mujoco401 folder")
    parser.add_argument("--tarball", type=Path, help="Optional local npm tarball")
    args = parser.parse_args()
    data = args.tarball.read_bytes() if args.tarball else urlopen(URL, timeout=60).read()
    if hashlib.sha512(data).digest() != base64.b64decode(SHA512):
        raise ValueError("Unexpected @mujoco/mujoco 4.0.1 archive")
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        install(args.output / "mujoco401", archive.extractfile("package/mujoco.js").read(),
                archive.extractfile("package/mujoco.wasm").read())
