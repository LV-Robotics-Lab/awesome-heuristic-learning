"""Restore only the SHA-checked PixelCodePolicy files needed by Push-T."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

LAB = Path(__file__).resolve().parents[2] / "docs/lab/pixel"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("empty_directory", type=Path)
    target = ap.parse_args().empty_directory.resolve()
    if target.is_relative_to(LAB.parents[1]):
        raise ValueError("Restore the original tree outside docs")
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        raise FileExistsError(target)
    release = json.loads((LAB / "release.json").read_text())
    for local, entry in release["files"].items():
        data = (LAB / local).read_bytes()
        if sha256(data).hexdigest() != entry["sha256"]:
            raise ValueError(f"Release mismatch at {local}")
        path = (target / entry["path"]).resolve()
        if not path.is_relative_to(target):
            raise ValueError(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    print(release["repo"], release["commit"], target)


if __name__ == "__main__":
    main()
