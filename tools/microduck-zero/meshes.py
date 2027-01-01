"""Fetch original assets for a local non-commercial test. Do not copy them to docs."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

REV = "1e79c29c97d8b38aee9eefde77a545860ba7658e"
ASSETS = "src/mjlab_microduck/robot/microduck/assets/"
ROOT = "https://raw.githubusercontent.com/pollen-robotics/microduck_rl/" + REV + "/" + ASSETS
BACKUP = "https://cdn.jsdelivr.net/gh/pollen-robotics/microduck_rl@" + REV + "/" + ASSETS
GOLDEN = "db426c01a4281271f47d683417e23248bbdf19d2"


def names(model):
    hashes = {name: h for h, name in map(str.split, (model / "assets.sha256").read_text().splitlines())}
    xml = ET.parse(model / "robot_walk.xml")
    all_files = {Path(m.get("file")).stem: m.get("file") for m in xml.findall(".//asset/mesh")}
    collision = {all_files[g.get("mesh")] for g in xml.iter("geom")
                 if g.get("class") != "visual" and g.get("mesh")}
    visible = set(all_files.values())
    assert collision == {"power_support.stl", "leg.stl", "sole_left.stl", "sole_right.stl"}
    return list(sorted(collision)) + list(sorted(visible-collision)), hashes


def obtain(directory, full=False):
    model = directory / "model"
    assets = model / "assets"
    assets.mkdir(exist_ok=True)
    files, hashes = names(model)
    for name in files if full else files[:4]:
        assert name == Path(name).name
        target = assets / name
        expected = hashes[name]
        if not target.is_file() or sha256(target.read_bytes()).hexdigest() != expected:
            error = None
            for origin in (ROOT, BACKUP, ROOT):
                try:
                    with urlopen(Request(origin + name, headers={"Accept": "*/*"}), timeout=40) as response:
                        raw = response.read(20_000_000)
                    if sha256(raw).hexdigest() != expected:
                        raise ValueError("Mesh checksum")
                    target.write_bytes(raw)
                    break
                except (OSError, ValueError) as cause:
                    error = cause
            else:
                raise ValueError(name) from error
        print(name, target.stat().st_size, flush=True)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--viewer", action="store_true", help="also acquire the walking model's visual meshes")
    args = parser.parse_args()
    obtain(args.source, args.viewer)
