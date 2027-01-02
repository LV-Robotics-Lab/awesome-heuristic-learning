"""Check a clean upstream tree and optionally the WASM build inputs before use."""
import argparse
from hashlib import sha256
from pathlib import Path

# Digest of each ordered sequence of paths and individual SHA-256 hashes.
expected = {
    "src": "5ad49de4e4267b4537f8eb1817fa114a3af5f3b9d843680853116a8085666c92",
    "mj334": "d372d72ea7dc40401647542d5e5b13fd0ad434b2c22451ce621ab43124941ddf",
    "ccd": "9bb5c59317e55e4ed85d35e29320b189a7cea77451f3ec20458108b5bf13821d",
}
def files(root, name):
    if name == "src":
        for f in root.rglob("*"):
            if not f.is_file():
                continue
            path = f.relative_to(root)
            if path.parts[0] == ".git" or "__pycache__" in path.parts or path.name == ".DS_Store":
                continue
            yield path
        return
    patterns = {
        "mj334": ["LICENSE", "src/engine/*.c", "src/engine/*.h", "include/mujoco/*.h",
                  "src/thread/thread_pool.h", "src/thread/thread_task.h"],
        "ccd": ["BSD-LICENSE", "src/*.c", "src/*.h", "src/ccd/*.h"],
    }
    for glob in patterns[name]:
        for f in root.glob(glob):
            yield f.relative_to(root)

def digest(folder, name):
    result = sha256()
    for path in sorted(files(folder, name), key=lambda p: p.as_posix()):
        source = folder / path
        if source.is_symlink():
            raise ValueError(f"Expected a regular file at {source}")
        result.update(path.as_posix().encode() + b"\0" + sha256(source.read_bytes()).digest())
    return result.hexdigest()

def check(folder, name):
    got = digest(folder, name)
    if got != expected[name]:
        raise SystemExit(f"{name} differs from the pinned input. Check the source revision, line endings and unexpected files.")
    print("OK", name, got)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--wasm", action="store_true", help="also check ./mj334 and ./ccd")
    args = parser.parse_args()
    check(args.source, "src")
    if args.wasm:
        for name in ("mj334", "ccd"):
            check(Path(name), name)
