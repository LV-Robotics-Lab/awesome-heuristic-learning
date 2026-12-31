"""Fetch a fixed, verified upstream copy for *local* comparison only."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import json
from published import RECORDS
from manifest import STAGE, COMMIT, REPO, SPACE, PINS


def receive(url, dest, digest, size):
    if dest.is_symlink():
        raise RuntimeError("Use an empty scratch directory")
    if dest.exists():
        received = dest.read_bytes()
    else:
        request = Request(url, headers={"User-Agent": "OCR-comparison/1"})
        with urlopen(request, timeout=80) as response:
            if urlsplit(response.geturl()).scheme != "https":
                raise RuntimeError("Unexpected transport")
            received = response.read(size + 1)
    if len(received) != size or sha256(received).hexdigest() != digest:
        raise ValueError("Size or digest mismatch for " + dest.name)
    if not dest.exists():
        with dest.open("xb") as f:
            f.write(received)
    print(dest.name, len(received))


def provision(to):
    source = to / "upstream"
    extra = to / "space"
    records = to / "records"
    for path in (source, extra, records):
        if path.is_symlink():
            raise RuntimeError("Use an empty scratch directory")
        path.mkdir(parents=True, exist_ok=True)
    root = f"https://raw.githubusercontent.com/{REPO}/{COMMIT}/"
    hf = f"https://huggingface.co/spaces/Yesianrohn/ocr-without-neural-nets/resolve/{SPACE}/examples/"
    for path, (size,digest) in RECORDS.items():
        receive(root + path, records / Path(path).name, digest, size)
    rows = (STAGE / "pins.js").read_text(encoding="utf-8").split("export const files={\n")[1].split("};")[0]
    assets = json.loads("{" + rows.rstrip(",\n") + "}")
    for name, (kind, size, digest) in assets.items():
        if Path(name).name != name:
            raise ValueError("Unexpected path")
        if kind == "remote":
            if PINS[kind][name] != digest:
                raise ValueError("Unexpected source pin")
            receive(root + name, source / name, digest, size)
        elif kind == "space":
            receive(hf + name, extra / name, digest, size)


if __name__ == "__main__":
    p = ArgumentParser()
    p.add_argument("work", type=Path)
    provision(p.parse_args().work)
