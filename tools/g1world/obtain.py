"""Download pinned source and assets to a private study directory, or check it offline."""
import argparse
from hashlib import file_digest, sha256
import json
from pathlib import Path
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

MANIFEST = Path(__file__).resolve().parents[2] / "docs/lab/g1world/sources.json"


def verify(root, download=False):
    data = json.loads(MANIFEST.read_text())
    for role, pin in data.items():
        folder = root / "upstream" if role == "model" else root
        if not download:
            assert folder.is_dir(), folder
        for name, info in pin["files"].items():
            dst = folder / name
            if not dst.resolve().is_relative_to(root.resolve()):
                raise ValueError(name)
            if not dst.exists() and download:
                url = f"https://raw.githubusercontent.com/{pin['repo']}/{pin['sha']}/{name}"
                for attempt in range(3):
                    try:
                        with urlopen(Request(url, headers={"User-Agent":"G1WorldBenchRepro"}), timeout=90) as resp:
                            buf = resp.read(info["size"] + 1)
                        break
                    except HTTPError as e:
                        if attempt == 2 or e.code < 500:
                            raise
                        sleep(1 + attempt)
                    except (URLError, TimeoutError):
                        if attempt == 2:
                            raise
                        sleep(1 + attempt)
                if len(buf) != info["size"] or sha256(buf).hexdigest() != info["sha256"]:
                    raise ValueError(f"Source changed: {name}")
                dst.parent.mkdir(parents=True, exist_ok=True)
                with dst.open("xb") as out:
                    out.write(buf)
            with dst.open("rb") as f:
                if file_digest(f, "sha256").hexdigest() != info["sha256"]:
                    raise ValueError(f"Hash mismatch: {name}")
        print(pin["repo"], pin["sha"], len(pin["files"]), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--download", action="store_true")
    opt = parser.parse_args()
    verify(opt.folder, opt.download)
