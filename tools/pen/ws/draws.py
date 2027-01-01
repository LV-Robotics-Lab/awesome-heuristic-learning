"""Create only release conditions and a separate picker index of published outcomes."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
from native import FIRST, SEEDS, publication


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("release", type=Path)
    p.add_argument("destination", type=Path)
    p.add_argument("--prepare", type=Path, default=Path(__file__).resolve().parents[1] / "prepare.py")
    args = p.parse_args()
    data = publication(args.release)
    with np.load(args.release / "upstream/scene.npz", allow_pickle=False) as pack:
        digest = hashlib.sha256(pack["mjb"].tobytes()).hexdigest()
        assert digest == "c8e7f83c2552225a2f46370e9b04e6d736e67bd8f725d709502a6dcf58fbcc7b"
        plant = np.asarray([*pack["dynamic"], *(pack["static"] - pack["dynamic"]),
                            float(pack["speed"])], dtype="<f8")
        assert hashlib.sha256(plant.tobytes()).hexdigest() == (
            "152938ce030f3587dcef738c664283a6696f048f389dc12801920af0cdeb6f9b")
    release = runpy.run_path(str(args.prepare))["release"]
    drops = []
    groups = {"ws": [], "base": [], "neither": [], "miss": []}
    for seed in SEEDS:
        r = release(seed)
        drops.append([*r["q"], *r["offset"], *r["rotation"]])
        a, b = data[seed]["ws"], data[seed]["base"]
        if a["passed"] and not a["audit"]["passed"]:
            groups["miss"].append(seed - FIRST)
        if not (a["passed"] and b["passed"]):
            groups["ws" if a["passed"] else "base" if b["passed"] else "neither"].append(
                seed - FIRST)
    assert list(map(len, groups.values())) == [107, 35, 6, 1]
    assert groups["miss"] == [11937687497 - FIRST]
    raw = np.asarray(drops, "<f8").tobytes()
    assert len(raw) == 8 * 1024 * 19
    print("draws.bin", hashlib.sha256(raw).hexdigest())
    out = args.destination
    out.mkdir(parents=True, exist_ok=True)
    (out / "draws.bin").write_bytes(raw)
    text = "// Seed offsets from the two published JSONL files and the motion audit.\n"
    text += "// For the release selector only. This file does not enter the worker.\n"
    text += "export const published = " + json.dumps(groups, indent=0).replace("\n", "") + ";\n"
    (out / "picker.js").write_text(text)


if __name__ == "__main__":
    main()
