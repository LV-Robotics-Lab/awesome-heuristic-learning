"""Extract just the executable release and the two JSON objects that it needs."""
import base64
import csv
import gzip
import hashlib
import json
import sys
from pathlib import Path

COMMIT = "85e30ef9ea4cb16255b27fcfc05bee8c66182ec8"
source = Path(sys.argv[1])
out = Path(__file__).resolve().parents[2] / "docs/lab/dexcuber"
check = "--check" in sys.argv[2:]
out.mkdir(exist_ok=True, parents=True)
records = {}

def take(path):
    b = (source / path).read_bytes()
    records[path] = hashlib.sha256(b).hexdigest()
    return b

def save(path, content):
    path = out / path
    if isinstance(content, str):
        content = content.encode()
    if check:
        prior = path.read_bytes()
        if prior[:2] == b"\x1f\x8b":
            prior, content = gzip.decompress(prior), gzip.decompress(content)
        assert content == prior, path
    else:
        path.write_bytes(content)

def compact(path, value):
    raw = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
    save(path, gzip.compress(raw, mtime=0))

def clean(text):
    return "\n".join(line.rstrip() for line in text.rstrip().splitlines()) + "\n"

for name in ["LICENSE", "NOTICES.txt", "THIRD_PARTY.md", "mujoco.js", "manifest.json"]:
    save(name, clean(take(name).decode()))
for name in ["planner.mjs", "observe.js", "servo.js", "search.js", "anchor.js", "audit.js"]:
    text = take("src/" + name).decode()
    save(name, clean(text.replace('from "three"', 'from "./math182.js"')))
save("worker.txt", take("src/worker.js"))
save("mujoco.bin", gzip.compress(take("mujoco.wasm"), mtime=0))
for base in ["hand.xml", "policy", "actions.bin", "fingers.bin"]:
    save(base.split(".")[0] + ".bin", take(base + ".gz"))

release = json.loads(take("index.html").decode().split('id="data">',1)[1].split("</script>",1)[0])
scene, tables = release["scene"], release["tables"]
mesh = base64.b64decode(scene.pop("mesh"))
homes = [b["home"] for b in scene["bodies"] if "home" in b and 13 <= b.get("at",-1) < 93]
assert len(homes)==20 and len(scene["bodies"])==125
assert 2 * sum(a+b for a,b in scene["table"]) == len(gzip.decompress(mesh))
scene["normal"] = tables["normal"]
save("mesh.bin", mesh)
compact("planner.bin", {"tables":tables, "homes":homes, "scene":scene})
tests = list(csv.DictReader(take("trials.csv").decode().splitlines()))
assert len(tests)==160
save("scrambles.js", "export const trials = [\n" + "".join(
    "  " + json.dumps([int(row["seed"]),row["scramble"]]) + ",\n" for row in tests) + "];\n")
save("source.json", json.dumps(dict(commit=COMMIT,sha256=records),indent=2)+"\n")
