"""Generate initialization data, never controller output or future states."""
from argparse import ArgumentParser
import hashlib
import json
from pathlib import Path
import runpy
import numpy as np

from pins import ROOT, PINS, version


def build(folder, out, prepare, boundary):
    version()
    out.mkdir(exist_ok=True, parents=True)
    release = runpy.run_path(str(prepare))["release"]
    def sample(seed):
        s = release(seed)
        return s["q"] + s["offset"] + s["rotation"]
    seeds = [*range(1034200, 1034328), boundary]
    assert boundary >= 3_000_000
    starts = np.asarray([sample(s) for s in seeds], dtype="<f8")
    assert starts.shape == (129,19)
    data = starts.tobytes()
    (out / "draws.bin").write_bytes(data)
    sha = lambda b: hashlib.sha256(b).hexdigest()
    sources = {k: v for k, v in PINS["conan"].items() if (folder / "seven" / (k+".txt")).exists()}
    for f, digest in sources.items():
        assert sha((folder / "seven" / (f+".txt")).read_bytes()) == digest
    tf = {k: PINS["noesis"]["examples/"+k] for k in ("dex_pen_spin.noe", "dex_pen_spin_thick.noe")}
    for f, digest in tf.items():
        assert sha((folder / (f+".txt")).read_bytes()) == digest
    manifest = dict(first=seeds[0], count=len(seeds)-1, boundary=boundary,
                    draws=sha(data), adapter=sha((folder/"bridge.py.txt").read_bytes()),
                    conan=sources, rust=tf, evaluator=PINS['unitree']['eval.py'],
                    scene=PINS['unitree']['scene.npz'],
                    weng={k: v for k, v in PINS["unitree"].items() if k.startswith("365b")})
    body = "// Release inputs and source digests from tools/pen/paired/draws.py.\n"
    body += "export const inputs=" + json.dumps(manifest, indent=2) + ";\n"
    (out / "inputs.js").write_text(body)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path)
    p.add_argument("--assets", type=Path, default=ROOT.parents[2] / "docs/lab/pen/paired")
    p.add_argument("--prepare", type=Path, default=ROOT.parent / "prepare.py")
    p.add_argument("--boundary", type=int)
    args = p.parse_args()
    seed = args.boundary or json.loads((ROOT / "frontier.json").read_text())["seed"]
    build(args.assets, args.output, args.prepare, seed)
