"""Pinned external inputs. The supported runs never contact an arm."""
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
SHARED = Path(os.environ.get("GJ_SHARED", ROOT))
OUT = ROOT / "docs/lab/green-j"
PINS = json.loads((OUT / "pins.json").read_text())
MANIFEST = "b3363d43af3e09e15584cf8a21542de1d74d2206a8fdde59188d142fdbd1b8c6"
LAYOUTS = {"jepa": [84, 90, 111, 117, 141, 163],
           "jepa_perturbation": [6, 12, 44, 73, 78, 86]}
PAINTS = ("JEPA", "PEJA", "EPJA")
PROGRAMS = ["yq"] + list(map(str, range(301, 309)))


def read(path, digest):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError(f"Unexpected bytes in {path}")
    return raw


def reviewed(green):
    return {key: read(green / key, digest) for key, digest in PINS["files"].items()}


def inputs(brian, rgb):
    sys.path.insert(0, str(SHARED / "tools/jepa2265"))
    import pack
    pack.check(brian)
    if pack.mj.__version__ != "4.2.0":
        raise ValueError("MuJoCo 4.2.0 required")
    pack.CASES = LAYOUTS
    sys.path.insert(0, str(brian.resolve()))
    rows = list(map(json.loads, read(rgb / "results/match/cases.jsonl", MANIFEST).splitlines()))
    for task, indices in LAYOUTS.items():
        first = [i for i, r in enumerate(rows)
                 if r["condition"] == "standard" and r["scene"]["task"] == task][:6]
        if first != indices:
            raise ValueError((task, first, indices))
    return pack, {i: rows[i]["scene"] for group in LAYOUTS.values() for i in group}


if __name__ == "__main__":
    # Fetch into an external scratch directory. This command never executes a download.
    from urllib.request import urlopen
    dest = Path(sys.argv[1]).resolve()
    for key, digest in PINS["files"].items():
        path = dest / key
        if path.exists():
            read(path, digest)
            continue
        url = f'https://raw.githubusercontent.com/{PINS["repo"]}/{PINS["sha"]}/green-j/{key}'
        with urlopen(url, timeout=45) as response:
            raw = response.read(1 << 20)
        if sha256(raw).hexdigest() != digest:
            raise ValueError(url)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
        print(path)
