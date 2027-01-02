"""Independent untraced native baseline, then compare observation against that baseline."""
import hashlib
import json
from pathlib import Path
import platform
import sys
import cv2
import numpy as np
import PIL

here = Path(__file__).resolve().parent
lab = here.parents[1] / "docs" / "lab" / "latex-ocr"
sys.path[:0] = [str(lab / "original"), str(lab)]
from latex_ocr import LaTeXOCR, read_image, preprocess, extract_atoms
from observe import recognize, rect

hashes = json.loads((lab / "hashes.json").read_text())
engine = LaTeXOCR()
result = dict(python=platform.python_version(), opencv=cv2.__version__, numpy=np.__version__,
              pillow=PIL.__version__, weights=hashes["math.npz"], examples={})
for name, digest in hashes.items():
    src = lab / "original" / name
    assert hashlib.sha256(src.read_bytes()).hexdigest() == digest
    if src.suffix != ".png":
        continue
    gray = read_image(src)
    tex = engine.read(gray, compact=True)
    mask, _ = preprocess(gray)
    count, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    atoms, _ = extract_atoms(mask, engine.bank)
    trace = json.loads(recognize(src))
    assert tex == trace[-1]["tex"]
    symbols = [[rect(a), a.kind, a.token] for a in atoms]
    assembled = next(x for x in trace if x["kind"] == "symbols")
    assert symbols == [[a["box"], a["kind"], a["token"]] for a in assembled["symbols"]]
    result["examples"][src.stem] = dict(
        gray=hashlib.sha256(gray.tobytes()).hexdigest(),
        mask=hashlib.sha256(mask.tobytes()).hexdigest(), components=stats[1:, :4].tolist(),
        symbols=symbols, tex=tex,
        crops=[hashlib.sha256(a.mask.astype(np.uint8).tobytes()).hexdigest() for a in atoms],
        regions=[[x["role"], x["depth"], x["tex"]] for x in trace if x["kind"] == "region"],
        features=[x["box"] for x in trace if x["kind"] == "feature"],
        calls=[x["stack"] for x in trace])
    print(src.stem, count - 1, len(atoms), len(trace))
(here / "native.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":"))+"\n")
