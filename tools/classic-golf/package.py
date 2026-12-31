"""Prepare a deterministic, single-environment subset of the pinned Python packages."""
import argparse
import base64
import hashlib
import importlib.metadata as md
import io
import json
from pathlib import Path
import sys
import zipfile

BASE = Path(__file__).resolve().parents[2] / "docs/lab/classic-golf"
PIN = "27be6f38f7f6bae18d95d5cf1020db3eb769c311"
NAMES = {"cartpole": "CartPole-v1", "acrobot": "Acrobot-v1", "mountaincar": "MountainCar-v0",
         "mountaincar-cont": "MountainCarContinuous-v0", "pendulum": "Pendulum-v1"}
BLOBS = {
    "LICENSE": "f57a0ee58119dac916d77b0927ee183d45fdcdb2",
    "common.py": "4bdc0c2827651620ad3de4b8134190f7a9e18b32",
    "tasks/acrobot.py": "e6592cb8fc6edc3a9bf9e09f9235d04f0dcb2aac",
    "tasks/cartpole.py": "eeb5a08aa103807e13b80a21e8cb670a56aac9b3",
    "tasks/pendulum.py": "bcfcb160b16491d08b3152091412644cb0f702d3",
    "tasks/mountaincar.py": "b85369d5be97fdaa6e8e4d2deab8cc3c0e0df48a",
    "tasks/mountaincar-cont.py": "64230e45cd8dbd903b3761aded3add6db9624062",
    "results/verified.json": "4bbc724fcd785137a733a9fcbc190b19a73474af",
}


def original(root):
    out = {}
    for name, expected in BLOBS.items():
        raw = (root / name).read_bytes()
        if hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest() != expected:
            raise ValueError(f"{name} differs from tantansir/policy-golf@{PIN}")
        out[name] = raw
    return out


def sources():
    from gymnasium import make

    for name in NAMES.values():
        with make(name) as env:
            env.reset(seed=300000)
            env.step(env.action_space.sample())
    loaded = {Path(x.__file__).resolve() for n, x in sys.modules.items()
              if n == "gymnasium" or n.startswith("gymnasium.")}
    out = {}
    for package, version in [("gymnasium", "1.4.0"), ("typing_extensions", "4.16.0")]:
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
    # Embed only import-time dependencies for the classic tasks. No parallel workers or rendering assets.
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as arc:
        for name, raw in sorted(source.items()):
            item = zipfile.ZipInfo(name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            arc.writestr(item, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    return stream.getvalue()


def emit(root, write):
    packs, upstream = sources(), original(root)
    files = {"gym.bin": bundle(packs), "LICENSE-golf.txt": upstream["LICENSE"]}
    files.update({n + ".txt": b for n, b in packs.items() if n.startswith("LICENSE-")})
    files.update({Path(n).name + ".txt": b for n, b in upstream.items() if n.endswith(".py")})
    stamp = {n: [len(raw), hashlib.sha256(raw).hexdigest()] for n, raw in sorted(files.items())}
    release = {"pin": PIN, "files": stamp}
    files["release.json"] = (json.dumps(release, indent=2) + "\n").encode()
    for name, content in files.items():
        target = BASE / name
        if write:
            target.write_bytes(content)
        elif target.read_bytes() != content:
            raise ValueError(f"{name} rebuild differs")
    print(len(packs), "files inside gym.bin", stamp["gym.bin"])
    print("release.json:", len(files["release.json"]), hashlib.sha256(files["release.json"]).hexdigest())


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("--write", action="store_true")
    args = p.parse_args()
    emit(args.checkout, args.write)
