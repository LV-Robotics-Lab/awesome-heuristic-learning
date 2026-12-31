"""Extract the original test prefixes and run the released evaluator's Node driver."""
import argparse
import ast
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
import prepare

PINS = {
    "lib.py": "887ac08a7bca9c49d750fb959c934fdb80bd7c153312e6b722a68ac7b3f986e6",
    "run.js": "ef7fb5df37fb498f28c02100689adbd0f1ad0017ca869fb4fd2d5b32ea8a37fd",
    "video/engine.js": "d7bfb742aff8eb43a36d2e1c218d82b0fbb95b743327ae1ce5bf59a8771c9cd4",
    "programs/mix3_4096.js": "d622245861b73509499baa6a3a5526be402a5c8a0f4e089107e726451b8adf99",
}
HERE = Path(__file__).resolve().parents[2] / "docs/lab/sketch-4kb"


def inspect_source(repo):
    for path, digest in PINS.items():
        if hashlib.sha256((repo/path).read_bytes()).hexdigest() != digest:
            raise ValueError("Unexpected program version "+path)
    # Import only the four checked NumPy helpers, with no pickle loader,
    # graphics libraries, network, training or GPU dependencies.
    body = ast.parse((repo/"lib.py").read_text()).body
    operations = [f for f in body if isinstance(f, ast.FunctionDef)
                  and f.name in {"strokes_of", "seglen", "ink", "cut"}]
    ops = {"np": np}
    exec(compile(ast.Module(body=operations, type_ignores=[]), "lib.py", "exec"), ops)
    return ops


def make_inputs(repo, testdir):
    examples = json.loads((HERE/"test.json").read_bytes())
    ops = inspect_source(repo)
    drawn, next_stroke = [], []
    for group in prepare.FILES:
        raw = prepare.member(group, testdir)
        n = 0
        for index, pen in enumerate(prepare.pen_deltas(raw, group)):
            s = ops["strokes_of"](pen)
            if not 2 <= len(s) <= 16 or sum(map(ops["ink"], s)) <= 0:
                continue
            raw_id, xy, cuts, whole = examples[group][n]
            assert raw_id == index and [p.tolist() for p in s] == xy
            for j, f in enumerate(prepare.FRACTIONS):
                seen, down = ops["cut"](s, f)
                observed = [np.round(p, 2).tolist() for p in seen]
                i, k, *tip = cuts[j]
                parts = xy[:i]
                if k:
                    parts.append(xy[i][:k]+[tip])
                assert observed == parts and bool(k) == down
                stop = min(len(s)-1, max(1, int(round(f*len(s)))))
                assert whole[j] == stop
                drawn.append(dict(s=observed, d=int(down)))
                next_stroke.append(dict(s=xy[:stop], d=0))
            n += 1
            if n == 250:
                break
        assert n == 250
    return drawn, next_stroke


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repo", type=Path)
    parser.add_argument("dest", type=Path)
    parser.add_argument("--local", type=Path)
    options = parser.parse_args()
    code, dest = options.repo.resolve(), options.dest.resolve()
    dest.mkdir(parents=True, exist_ok=True)
    todo = make_inputs(code, options.local)
    print("Verified all 4,500 inputs with the published cut and split rules", flush=True)
    for key, inputs in zip(("ink", "next"), todo):
        data, reference = dest/(key+".json"), dest/(key+"-node.json")
        if reference.exists() or data.exists():
            raise FileExistsError("Use a fresh output directory")
        data.write_text(json.dumps(inputs, separators=(",", ":")))
        # The upstream runner reads only visible s / d. AR must be unset.
        subprocess.run(["node", str(code/"run.js"), str(code/"programs/mix3_4096.js"),
                        str(data), str(reference)], cwd=dest, env={"PATH": os.environ["PATH"]},
                       check=True, timeout=300)
        result = json.loads(reference.read_bytes())
        if result["bad"] or len(result["R"]) != len(inputs):
            raise ValueError("Incomplete reference run")
        print(key, len(result["R"]), "calls", flush=True)


if __name__ == "__main__":
    main()
