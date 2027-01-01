"""Package the published Python modules, original XML and binary STL files."""
from pathlib import Path
import gzip
import hashlib
import json
import subprocess
import sys

PIN = "28fbd5e117419906d35743f1d8ffe5d4e6b76558"
if subprocess.check_output(["git", "rev-parse", "HEAD"]).decode().strip() != PIN:
    raise SystemExit(f"Run from a clean upstream checkout at {PIN}")
out = Path(__file__).resolve().parents[2]/"docs/lab/s10piper"
out.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(Path.cwd()))
from train.search import initial

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

folder = Path("assets/s10_piper")
for entry in (folder/"SHA256SUMS").read_text().splitlines():
    h, path = entry.split(maxsplit=1)
    assert sha((folder/path).read_bytes()) == h, path

manifest = {}
payload = bytearray()
def add(path, raw):
    manifest[str(path)] = [len(payload), len(raw), sha(raw)]
    payload.extend(raw)

files = [Path("LICENSE"), folder/"LICENSE.txt", folder/"S10_Piper.xml",
         *sorted(Path("s10").glob("*.py")), Path("train/__init__.py"),
         Path("train/rollout.py"),Path("train/search.py"),Path("train/replay.py"),
         *sorted(Path("configs").glob("*.json")), *sorted((folder/"meshes").rglob("*.STL"))]
assert sum(f.suffix==".STL" for f in files)==27
subprocess.run(["git","diff","--quiet","HEAD","--",*files],check=True)
for f in files:
    add(f, f.read_bytes())
for src, dst in (("LICENSE","LICENSE"),(folder/"LICENSE.txt","MODEL-LICENSE.txt")):
    (out/dst).write_bytes(Path(src).read_bytes())
add("start.json", (json.dumps(initial(), indent=2)+"\n").encode())
compressed = gzip.compress(bytes(payload), compresslevel=6, mtime=0)
(out/"s10.bin").write_bytes(compressed)
meta = dict(commit=PIN, files=manifest, sha256=sha(compressed), size=len(compressed))
(out/"manifest.json").write_text(json.dumps(meta, indent=2,ensure_ascii=False)+"\n")
print(len(payload), len(compressed), meta["sha256"])
