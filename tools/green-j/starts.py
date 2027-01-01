"""Produce only randomized starts, using the same model reduction checks as JEPA RGB."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from inputs import inputs, OUT, SHARED, read


def build(brian, rgb):
    pack, _ = inputs(brian, rgb)
    ref = SHARED / "docs/lab/jepa2265"
    baseline = json.loads((ref / "files.json").read_text())
    with TemporaryDirectory() as temp:
        tmp = Path(temp)
        pack.build(brian, rgb, tmp, None)
        models = json.loads((tmp / "files.json").read_text())
        for name in ("compact.py", "LICENSE-JEPA-RGB.txt", "LICENSE-PiPER.txt"):
            assert (ref / name).read_bytes() == (tmp / name).read_bytes()
        for key, item in models.items():
            name = item["name"]
            if key not in baseline:
                (OUT / name).write_bytes((tmp / name).read_bytes())
                continue
            # Existing mesh IDs are stable. JEPA uses a prefix of the shared geometry.
            src = baseline[key]
            expected = gzip.decompress((ref / src["name"]).read_bytes())
            actual = gzip.decompress((tmp / name).read_bytes())
            if key == "mesh":
                assert expected.startswith(actual) and src["parts"][:len(item["parts"])] == item["parts"]
            else:
                assert expected == actual and src == item
            models[key] = dict(src, name="../jepa2265/" + src["name"])
        raw = pack.encode(models)
        (OUT / "files.json").write_bytes(raw)
        print("Shared manifest SHA-256", sha256(raw).hexdigest())


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
