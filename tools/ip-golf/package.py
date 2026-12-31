"""Verify tantansir's later leaderboard entry and rebuild its browser inputs."""
import argparse
import base64
import hashlib
from importlib.metadata import distribution
import json
from pathlib import Path

LAB = Path(__file__).resolve().parents[2] / "docs/lab"
IP = LAB / "ip-golf"
CLASSIC = LAB / "classic-golf"
PIN = "27be6f38f7f6bae18d95d5cf1020db3eb769c311"
ADDED = "9217b6a07981fd38bf9b90d281c0a795edcc0342"
TASK = "inverted-pendulum"
ENTRY = "entries/" + TASK + "/tantansir.py"
FIRST = 400_000_000 + int(ADDED[:8], 16) % 1_000_000_000
BLOBS = {
    "LICENSE": "f57a0ee58119dac916d77b0927ee183d45fdcdb2",
    "common.py": "4bdc0c2827651620ad3de4b8134190f7a9e18b32",
    "board.py": "b1dc697dd2cb0eb86b0f57e99848f89d6f8873d6",
    "entries/inverted-pendulum/tantansir.json": "70a4025d70f486d3f9351e4d9563404f89ae02e5",
    ENTRY: "1a6d5fc4232e11dcc270109ac6315b3e9c587bd8",
    "results/board.json": "eba734ccb33f74f2d0030ea0d3f00bc0a91e6847",
    "docs/board.json": "66fc6484eebda21909a53bf75b223f6439ed31b0",
}
GYM = "gymnasium/envs/mujoco/"
CORE = "2e15d59842fe77e427e010106bc47b8bd1b5d0be96dce64b7c835e11464c6ac5"


def checked(root):
    raw = {}
    for name, want in BLOBS.items():
        b = (root / name).read_bytes()
        if hashlib.sha1(b"blob %d\0" % len(b) + b).hexdigest() != want:
            raise ValueError(name + " differs from " + PIN)
        raw[name] = b
    digest = hashlib.sha256(raw[ENTRY]).hexdigest()
    meta = json.loads(raw["results/board.json"])[digest]
    info = json.loads(raw[ENTRY[:-2] + "json"])
    display = next(t for t in json.loads(raw["docs/board.json"])["tasks"] if t["key"] == TASK)
    if not (len(raw[ENTRY]) == meta["bytes"] == 25 and meta["seeds"] ==
            f"{FIRST}-{FIRST+499}, from commit {ADDED[:12]}" and meta["file"] == ENTRY
            and meta["n"] == meta["success"] == 500 and meta["mean_steps"] == 1000
            and display["entries"][0]["code"] == raw[ENTRY].decode("ascii")
            and display["entries"][0]["author"] == info["author"] == "tantansir"):
        raise ValueError("Leaderboard metadata mismatch")
    return raw, meta


def gym_files():
    dist = distribution("gymnasium")
    if dist.version != "1.4.0":
        raise RuntimeError("Requires Gymnasium 1.4.0")
    paths = {str(f): f for f in dist.files}
    out = {}
    for name in ("__init__.py", "inverted_pendulum_v5.py", "mujoco_env.py", "assets/inverted_pendulum.xml"):
        src = paths[GYM + name]
        b = src.locate().read_bytes()
        if (src.hash.mode != "sha256"
                or base64.urlsafe_b64encode(hashlib.sha256(b).digest()).rstrip(b"=").decode() != src.hash.value):
            raise ValueError("Bad Gymnasium wheel entry " + name)
        out[Path(name).name + (".txt" if name.endswith(".py") else "")] = b
    out["LICENSE-gymnasium.txt"] = paths["gymnasium-1.4.0.dist-info/licenses/LICENSE"].locate().read_bytes()
    return out


def build(root, classic, write):
    original, meta = checked(root)
    core = (classic / "gym.bin").read_bytes()
    if (hashlib.sha256(core).hexdigest() != CORE
            or (classic / "common.py.txt").read_bytes() != original["common.py"]):
        raise ValueError("Check shared classic-golf files first")
    items = {"tantansir.py.txt": original[ENTRY], "LICENSE-golf.txt": original["LICENSE"], **gym_files()}
    files = {**items, "../classic-golf/gym.bin": core, "../classic-golf/common.py.txt": original["common.py"]}
    stamps = {name: [len(data), hashlib.sha256(data).hexdigest()] for name, data in sorted(files.items())}
    release = {"pin": PIN, "added": ADDED, "first": FIRST, "count": meta["n"], "files": stamps}
    items["release.json"] = (json.dumps(release, indent=2) + "\n").encode()
    for name, data in items.items():
        if write:
            (IP / name).write_bytes(data)
        elif data != (IP / name).read_bytes():
            raise ValueError("Rebuild differs for " + name)
    print("Seeds", FIRST, "through", FIRST + 499)
    print("release.json", len(items["release.json"]), hashlib.sha256(items["release.json"]).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--classic", type=Path, default=CLASSIC)
    args = parser.parse_args()
    build(args.checkout, args.classic, args.write)
