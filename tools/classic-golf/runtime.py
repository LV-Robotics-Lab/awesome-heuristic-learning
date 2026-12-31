"""Optional local-only cache of six verified Pyodide 0.26.4 files for the offline gallery."""
import argparse
import hashlib
from pathlib import Path
import re
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2] / "docs"
CACHE = ROOT / "media/sources/pyodide-0.26.4"


def files():
    loader = (ROOT / "lab/py312.js").read_text()
    wheel = re.search(r"const wheel='([^']+)';", loader).group(1)
    found = re.findall(r"(?:'([^']+)'|\[wheel\]):\[(\d+),'([0-9a-f]{64})'\]", loader)
    if len(found) != 6:
        raise ValueError("Unexpected dependency list")
    for name, length, checksum in found:
        name = name or wheel
        if not re.fullmatch(r"[a-zA-Z0-9_.-]+", name) or name.startswith("."):
            raise ValueError(name)
        yield name, int(length), checksum


def fetch(name, length, checksum):
    error = None
    for domain in ("cdn", "gcore", "fastly"):
        try:
            url = f"https://{domain}.jsdelivr.net/pyodide/v0.26.4/full/{name}"
            req = Request(url, headers={"Accept-Encoding": "identity"})
            with urlopen(req, timeout=60) as source:
                data = source.read(length+1)
            if len(data) != length or hashlib.sha256(data).hexdigest() != checksum:
                raise ValueError(name)
            return data
        except (OSError, ValueError) as ex:
            error = ex
    raise error


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--fetch", action="store_true", help="Fetch missing files. Existing files are verified only.")
    args = p.parse_args()
    if args.fetch:
        CACHE.mkdir(parents=True, exist_ok=True)
    for name, length, checksum in files():
        target = CACHE / name
        if not target.is_file() and args.fetch:
            data = fetch(name, length, checksum)
            with target.open("xb") as f:
                f.write(data)
        raw = target.read_bytes()
        if len(raw) != length or hashlib.sha256(raw).hexdigest() != checksum:
            raise ValueError("Invalid local runtime file " + name)
        print(name, length, checksum)


if __name__ == "__main__":
    main()
