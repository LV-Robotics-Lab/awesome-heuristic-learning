"""Liu123215/HL-R6-RGB public R6 inputs and evidence checks."""
import hashlib
import json
from collections import Counter
from pathlib import Path
from zipfile import ZipFile

COMMIT = "d3e2489bffaf289616c29b7260aa4a4a4428a871"
SUMS = "a535334c1a9f6c2409d1c51367dfb246d585165552288a8453957e4a936cedab"
HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1] / "docs/lab/hlr6"
TASKS = ["jepa_arrange", "jepa_perturb", "marker_insert", "airpods_insert", "rubiks_turn"]
NAMES = ["jepa", "disturb", "marker", "pods", "cube"]
SHIPPED = {
    "sim/p.zip": "p.zip", "sim/policy.py": "loader.py.txt", "one.py": "one.py.txt",
    "sim/env.py": "env.py.txt", "sim/letters.py": "letters.py.txt",
    "assets/agilex_piper/piper.xml": "piper.xml.txt",
    "assets/agilex_piper/LICENSE": "LICENSE-PiPER.txt", "LICENSE": "LICENSE.txt",
    "NOTICE.md": "NOTICE.txt",
}
SOURCES = [*SHIPPED, "source/camera.py", "source/loader.py", "evaluate.py", "sim/eval.py",
           "eval/shifted.py", "requirements.txt", "README.md", "verify.py",
           "provenance/upstream.json", "provenance/frozen/protocol.json",
           "provenance/entry.json", "provenance/previous-seeds.json"]
SELECTION = [f"{block}-{10*i+j}" for i in (0, 67, 99) for block in range(1, 8) for j in range(10)]
WITNESSES = ["1-672", *(f"1-{j}" for j in range(10)), *(f"7-{j}" for j in range(10))]


def sha(b):
    return hashlib.sha256(b).hexdigest()


def plan_paths(block):
    if block == 7:
        return "independent/plan.json", "independent/runs.jsonl"
    name = f"block-{block:02d}"
    return f"provenance/frozen/{name}.json", f"results/{name}/runs.jsonl"


def check(root):
    if not __debug__:
        raise ValueError("Python assertions are required")
    sums = (root / "SHA256SUMS").read_bytes()
    assert sha(sums) == SUMS
    pin = dict(reversed(x.split("  ", 1)) for x in sums.decode().splitlines())
    names = SOURCES + [f for i in range(1, 8) for f in plan_paths(i)]
    for file in names:
        assert sha((root / file).read_bytes()) == pin[file], file
    with ZipFile(root / "sim/p.zip") as z:
        assert z.namelist() == ["camera.py"]
        assert z.read("camera.py") == (root / "source/camera.py").read_bytes()
    assert pin["sim/policy.py"] == pin["source/loader.py"]
    assert len((root / "sim/p.zip").read_bytes()) == 4586
    assert len((root / "sim/policy.py").read_bytes()) == 123
    assert json.loads((root / "provenance/entry.json").read_text()) == dict(bytes=284, sha256=pin["one.py"])
    credited = json.loads((root / "provenance/upstream.json").read_text())
    assert credited["commit"] == "220c9d79ebeed0d71e7586128f36a83a58465a45"
    for key, blob in credited["git_blobs"].items():
        f = (root / key).read_bytes()
        assert hashlib.sha1(b"blob " + str(len(f)).encode() + b"\0" + f).hexdigest() == blob
    return {k: pin[k] for k in names}


def cases(root):
    pin = check(root)
    meta = json.loads((root / "provenance/frozen/protocol.json").read_text())
    prior = set(json.loads((root / "provenance/previous-seeds.json").read_text()))
    seen = set()
    rows = {}
    for group in range(1, 8):
        name, log = plan_paths(group)
        plan = json.loads((root / name).read_text())
        if group != 7:
            assert pin[name] == meta["plans"][Path(name).name]
            assert meta["frozen"] <= plan["created"] <= meta["planned"]
        assert plan["sha256"] == meta["source"]
        assert all(pin[k] == h for k, h in plan["sha256"].items())
        assert plan["bytes"] == 4709 and plan["controller_files"] == {"sim/p.zip": 4586, "sim/policy.py": 123}
        assert len(plan["cases"]) == 1000
        for j, ((task, seed, extra), raw) in enumerate(zip(plan["cases"], (root / log).read_text().splitlines(), strict=True)):
            row = json.loads(raw)
            assert seed not in seen and seed not in prior and 0 < seed < 2**53
            assert (task, seed, extra) == (row["task"], row["seed"], row["extra"])
            assert task == TASKS[(j // 2) % 5] and extra == bool(j % 2)
            result = row["result"]
            assert row["steps"] == round(500 * result["seconds"]) and seed == result["seed"]
            assert type(result["passed"]) is bool
            for digest in [row["phase_sha256"], row["command_sha256"], *(a["sha256"] for a in row["trace"])]:
                assert len(bytes.fromhex(digest)) == 32
            seen.add(seed)
            rows[f"{group}-{j}"] = row
    assert len(rows) == len(seen) == 7000
    return rows
