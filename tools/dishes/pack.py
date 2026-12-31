"""Index verified upstream inputs and bundle only the separately MIT-licensed hands."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

OUT = Path(__file__).resolve().parents[2] / "docs/lab/dishes"
REPO = "Frank-ZY-Dou/Dynamics-Modeling"
REF = "351f8268fced7d398e2cb597c28ba35295438b3f"
ROOT = "PlayGround_Reconstruction/dishwashing"
HAND = "ffeb47f18545e135abba4386ff745c940cb8ce28"
WHEEL = dict(
    url="https://files.pythonhosted.org/packages/79/94/af6f1aab987675670e11a09862fed90a3258a10f1b51c149cec39ba427a4/mjlab-1.6.0-py3-none-any.whl",
    sha256="03d003854e2f44c48330c6dcf4c2253ff7641bb569747846825a21b9efa8540b",
)
MODULES = ("robot contact_model contact_servo marks fingernail full_drive full_station full_clean "
           "full_select full_pauses full_record").split()
PATHS = [f"src/{k}.py" for k in MODULES] + [
    "src/hand-assets.json", "src/full_fingers.json", "inputs/commands.json",
    "results/release.csv", "results/controls.json", "results/independent.json", "results/audit.json"
]

def digest(b):
    return hashlib.sha256(b).hexdigest()

def add(z, name, b):
    info = zipfile.ZipInfo(name)
    info.create_system = 3
    info.external_attr = 0o100644 << 16
    z.writestr(info, b, zipfile.ZIP_DEFLATED, 9)

def check(src):
    info = json.loads((OUT/"sources.json").read_bytes())
    assert info["commit"] == REF and set(info["files"]) == set(PATHS)
    for name, rec in info["files"].items():
        assert digest((src/name).read_bytes()) == rec["sha256"], name
    return info

def pack(src, wuji, write):
    if not write:
        check(src)
    files = {}
    for path in PATHS:
        b = (src/path).read_bytes()
        files[path] = dict(size=len(b), sha256=digest(b))
    hands = json.loads((src/"src/hand-assets.json").read_bytes())
    assert hands["commit"] == HAND and len(hands["files"]) == 56
    archive = OUT/"hands.zip"
    with zipfile.ZipFile(archive, "w" if write else "r") as z:
        def item(name, data):
            if write:
                add(z, name, data)
            else:
                assert data == z.read(name), name
        for name, count, sha in sorted(hands["files"]):
            assert ".." not in Path(name).parts and not Path(name).is_absolute()
            b = (wuji / "hand2/hand2_2/body" / name).read_bytes()
            assert (len(b), digest(b)) == (count, sha)
            item(name, b)
        item("LICENSE", (wuji/"LICENSE").read_bytes())
    info = dict(repo=REPO, commit=REF, root=ROOT, files=files, wheel=WHEEL,
                hands=dict(commit=HAND, sha256=digest(archive.read_bytes())))
    if write:
        (OUT/"sources.json").write_text(json.dumps(info, indent=2)+"\n")
        (OUT/"Wuji-LICENSE.txt").write_bytes((wuji/"LICENSE").read_bytes())
    else:
        assert info == check(src)
    print("Checked", len(files), "files and", len(hands["files"]), "hand assets.")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("src", type=Path, help="Public dishwashing folder at the pinned commit")
    ap.add_argument("wuji", type=Path, help="Pinned Wuji repository root")
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    pack(args.src, args.wuji, args.write)
