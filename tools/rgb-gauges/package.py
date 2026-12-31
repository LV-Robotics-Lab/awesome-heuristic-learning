"""Prepare a deterministic, single-environment subset of the pinned Python packages."""
import argparse
import base64
import csv
import hashlib
import importlib.metadata as md
import io
import json
from pathlib import Path
import sys
import zipfile


DEST = Path(__file__).resolve().parents[2] / "docs/lab/classic/gauges"
PIN = "9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474"
KEYS = ("A", "B1_2", "C1_2", "B2_2", "C2_2", "B3_2", "C3_2")
BLOBS = {
    "policies/A.py": "a2bdb4b8c600151bacc89bac0e166f783e529aef",
    "policies/B1_2.py": "e69e23bafa09bb6772a8f9ae7e778fa66f30e056",
    "policies/B2_2.py": "19b0e93f6ffda8c6a01142b77fb284c0be0da1f9",
    "policies/B3_2.py": "a73bfde06705b7a57187d19552df8e8f4ef15957",
    "policies/C1_2.py": "c4f82b40ecfa125b68f954e50931b623e1923045",
    "policies/C2_2.py": "bb5c6af4dc00c8602966ff2278744735dd1bbc65",
    "policies/C3_2.py": "bcbd905f67d0d1b7eb7a9d22edd002d2d3c5a606",
    "record/stress.json": "71e5aa7b1f652bd19f3a1ed0bf4d037c559fb889",
    "record/test.json": "7756f28fd5ebc704cd7839dace66832a84b19bd0",
    "results/stress.A.csv": "1340375a50aa38e9b652361cd5113e6451f83b5a",
    "results/stress.B1_2.csv": "94a9cb29fbe274fe0ae4953ed1b1c192a2ffc2b8",
    "results/stress.B2_2.csv": "aa684aff39badfe1f9cf69e9a58f1cf01b2345c5",
    "results/stress.B3_2.csv": "7abb439e832b08c1fded0f653a415e15268c6361",
    "results/stress.C1_2.csv": "9b88874986d1e3a8acb87de165c6c69e1283ae72",
    "results/stress.C2_2.csv": "4537c349163176f9a887d33edb14a2a8e824e975",
    "results/stress.C3_2.csv": "845b850c412b29bd321c3de356bf53b64b7d49fc",
    "results/test.A.csv": "f06121bc4ddd832eef8355d6792a432b68596280",
    "results/test.B1_2.csv": "d8f6b168c55b49a0cb2116654ada02cc64bbd666",
    "results/test.B2_2.csv": "8cd2ed9f95295c29dda2db387023cee12e5e2008",
    "results/test.B3_2.csv": "0d2d5667a6c711b8047f25fd65e4e1f6bef821fb",
    "results/test.C1_2.csv": "258262622b90ca188dad22cd2c49f3809004756c",
    "results/test.C2_2.csv": "0a567e07c911bd46de03a145c486519fb0a7bcf6",
    "results/test.C3_2.csv": "06f65e8f132d8428d71901862d8d2d971c38ce91",
    "task/judge.py": "2f99285b2972ccc27d73c7418a3a6d00621dfd83",
}


def original(root):
    out = {}
    for name, expected in BLOBS.items():
        raw = (root / name).read_bytes()
        if hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest() != expected:
            raise ValueError(f"{name} differs from baryon/heuristic-learning-lab@{PIN}")
        out[name] = raw
    return out


def sources():
    from gymnasium import make

    for name in ("Acrobot-v1",):
        with make(name) as env:
            env.reset(seed=300000)
            env.step(1)
    loaded = {Path(x.__file__).resolve() for n, x in sys.modules.items()
              if n == "gymnasium" or n.startswith("gymnasium.")}
    out = {}
    for package, version in [("gymnasium", "1.2.3"), ("typing_extensions", "4.16.0")]:
        dist = md.distribution(package)
        if dist.version != version:
            raise ValueError(f"{package} {version} needed")
        for path in dist.files:
            name = str(path)
            if name.endswith(".dist-info/licenses/LICENSE"):
                name = "LICENSE-" + package
            elif name not in {"typing_extensions.py"} and path.locate().resolve() not in loaded:
                continue
            if name in ("gymnasium/vector/async_vector_env.py", "gymnasium/vector/utils/shared_memory.py"):
                continue
            raw = path.locate().read_bytes()
            spec = base64.urlsafe_b64encode(hashlib.sha256(raw).digest()).rstrip(b"=").decode()
            if path.hash.mode != "sha256" or path.hash.value != spec:
                raise ValueError(f"{path} differs from wheel RECORD")
            if name == "gymnasium/vector/__init__.py":
                raw = raw.replace(b"from gymnasium.vector.async_vector_env import AsyncVectorEnv\n", b"")
                raw = raw.replace(b'    "AsyncVectorEnv",\n', b"")
            if name == "gymnasium/vector/utils/__init__.py":
                i = raw.index(b"from gymnasium.vector.utils.shared_memory import (")
                raw = raw[:i] + raw[raw.index(b")\n", i) + 2:]
                for verb in (b"create", b"read_from", b"write_to"):
                    raw = raw.replace(b'    "' + verb + b'_shared_memory",\n', b"")
            out[name] = raw
    if not {"LICENSE-gymnasium", "LICENSE-typing_extensions", "typing_extensions.py"} <= out.keys():
        raise ValueError("Missing licenses or dependency")
    return out


def bundle(source):
    # Embed only import-time dependencies for Acrobot-v1. No parallel workers or rendering assets.
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as arc:
        for name, raw in sorted(source.items()):
            item = zipfile.ZipInfo(name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            arc.writestr(item, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    return stream.getvalue()


def cases(upstream, paired):
    rows = list(csv.DictReader(paired.open()))
    local = {(r["set"], r["policy"], r["seed"]): r for r in rows}
    if len(rows) != len(local) or len(local) != 2800:
        raise ValueError("Expected exactly 2,800 paired runs")
    matrix, originals = [], {}
    for group, count in (("test", 300), ("stress", 100)):
        seeds = json.loads(upstream[f"record/{group}.json"])["items"]
        if len(seeds) != count:
            raise ValueError(group)
        for program in KEYS:
            raw = upstream[f"results/{group}.{program}.csv"].decode()
            for row in csv.DictReader(io.StringIO(raw)):
                key = (group, program, row["seed"])
                native = local[key]
                if any(native[k] != row[k] for k in ("case", "status")) or native["published"] != row["steps"]:
                    raise ValueError(key)
                originals[key] = row
        for n, fingerprint in seeds:
            seed = str(n)
            for name in KEYS:
                if local[group, name, seed]["case"] != fingerprint or (group, name, seed) not in originals:
                    raise ValueError("Unmatched initial state")
            # The runtime only needs test inputs and reset checks. Never ship outcomes to it.
            matrix.append([seed, group, fingerprint])
    if len({s for s,g,h in matrix}) != 400 or len({h for s,g,h in matrix}) != 400:
        raise ValueError("Non-distinct starts")
    return matrix, local, originals


def stamp(b):
    return [len(b), hashlib.sha256(b).hexdigest()]


def emit(root, paired, write):
    data = original(root/"experiments/feedback")
    matrix, _, _ = cases(data, paired)
    pack = sources()
    files = {"gym.bin": bundle(pack)}
    files.update({n + ".txt": b for n, b in pack.items() if n.startswith("LICENSE-")})
    judge = {}
    exec(compile(data["task/judge.py"], "judge.py", "exec"), judge)
    for row in matrix:
        seed, kind, fingerprint = row
        game = judge["make"](int(seed), "standard" if kind == "test" else "stress")
        if game.case_id != fingerprint:
            raise ValueError(f"Different native reset, {seed}")
        row.extend([game.env.unwrapped.state.astype("<f4").tobytes().hex(),
                    game.obs.astype("<f4").tobytes().hex(),
                    hashlib.sha256(game.image()).hexdigest()])
        game.env.close()
    files["starts.json"] = (json.dumps(matrix, separators=(",", ":")) + "\n").encode()
    release = {"pin": PIN, "source": {n: stamp(b) for n,b in data.items() if n.endswith(".py")},
               "local": {n: stamp(b) for n,b in files.items()}}
    files["release.json"] = (json.dumps(release, indent=2) + "\n").encode()
    for name, content in files.items():
        target = DEST / name
        if write:
            target.write_bytes(content)
        elif target.read_bytes() != content:
            raise ValueError(f"Difference in {name}")
        print(name, *stamp(content))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--paired", type=Path, default=Path(__file__).with_name("paired.csv"))
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    emit(args.source, args.paired, args.write)
