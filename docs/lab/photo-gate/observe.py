"""Capture real policy arrays at Python checkpoints. Keep labels outside Policy.act."""
import ast
import base64
import hashlib
import json
import os
import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent / "original"
SAMPLE = Path(os.environ.get("GATE_DATA", ROOT / "sample"))
DAYS = ("clear", "evening", "night", "sideways")
PETS = ["cats", "dogs"]
SAMPLES = {name: np.load(SAMPLE / f"practice_{name}.npy", allow_pickle=False) for name in PETS}


def helper(name, which, **context):
    # Only these functions are needed. Skip the upstream CLI, fcntl and multiprocessing setup.
    src = ROOT / name
    block = ast.parse(src.read_text())
    block.body = [f for f in block.body if isinstance(f, ast.FunctionDef) and f.name == which]
    context.update(np=np, Image=Image, hashlib=hashlib)
    exec(compile(block, name, "exec"), context)
    return context[which]


def policy(version):
    path = ROOT / "ledger" / "versions" / version / "policy.py"
    source = path.read_bytes()
    namespace = {}
    exec(compile(source, version + "/policy.py", "exec"), namespace)
    result = namespace["Policy"]()
    key = hashlib.sha256(source).hexdigest()[:16]
    with np.load(ROOT / "sample" / "numbers" / (key + ".npz"), allow_pickle=False) as numbers:
        result.numbers = {name: numbers[name] for name in numbers.files}
    return result


policies = {v: policy(v) for v in ("v05", "v06")}
camera = helper("world.py", "through_the_camera")
square = helper("prepare.py", "square", SIDE=64)
seed = helper("contract/evaluator.py", "seed_for")
practice = helper("look.py", "practice_photo",
                  evaluator=SimpleNamespace(seed_for=seed),
                  world=SimpleNamespace(photos=lambda pool, animal: SAMPLES[animal], through_the_camera=camera))


def rgb(a):
    return base64.b64encode(a.tobytes()).decode()


def thumbnails():
    return json.dumps([rgb(a[3::4, 3::4]) for name in PETS for a in SAMPLES[name]])


def input_photo(i, day):
    if day not in DAYS:
        raise ValueError("day")
    if i == -1:
        # The private crop is outside the practice set. Use a separate deterministic seed.
        return camera(square("/tmp/crop.png"), day, np.random.default_rng(seed("look", day+"-local", 0)))
    if not 0 <= i < 240:
        raise ValueError("index")
    return practice(PETS[i // 120], i % 120, day)


def result(f):
    x = f["described"]
    n = f["numbers"]
    z = (x - n["middle"]) / n["spread"]
    score = float(z @ n["weights"])
    terms = (z * n["weights"]).reshape(9, 800)
    best = np.argmax(np.abs(terms), axis=1)
    cells = []
    for i, k in enumerate(best):
        j = i * 800 + k
        cells.append(dict(score=float(terms[i].sum()), index=int(k), weight=float(n["weights"][j]),
                          mean=float(n["middle"][j]), spread=float(n["spread"][j]),
                          value=float(x[j]), z=float(z[j]), term=float(terms[i, k])))
    assert np.isclose(terms.sum(), score)
    return score, cells


def trace(i, day):
    checkpoints = []
    side = 0
    def capture(f, event, ret):
        nonlocal side
        name = f.f_code.co_name
        file = f.f_code.co_filename
        if event == "call":
            if file not in ("v05/policy.py", "v06/policy.py", "world.py"):
                return None
            f.f_trace_lines = name in ("describe", "one_side")
            return capture

        def record(kind, ms=390, line=None, **fields):
            frame, stack = f, []
            while frame and frame.f_code.co_filename in ("look.py", "world.py", file):
                stack.append(frame.f_code.co_name)
                frame = frame.f_back
            checkpoints.append(dict(kind=kind, file=file, line=line or f.f_lineno, delay=ms,
                                    stack=stack[::-1], side=side, **fields))

        local = f.f_locals
        if name in ("one_side", "describe") and event == "line":
            loc = f.f_lineno - (5 if name == "one_side" else 0)
            if loc == 45:
                strength = np.abs(local["likeness"]).max(axis=1)
                hot = int(strength.argmax())
                winner = local["likeness"][hot]
                key = int(np.abs(winner).argmax())
                record("match", line=f.f_lineno-1, hot=hot, key=key, peak=float(winner[key]),
                       heat=strength.round(5).tolist())
            if loc == 46:
                hits = np.count_nonzero(local["found"], axis=1)
                record("active", line=f.f_lineno-1, count=int(hits.sum()), heat=hits.tolist())
        if event != "return" or ret is None:
            return capture
        if name == "through_the_camera":
            record("camera", 660, photo=rgb(ret), raw=rgb(local["photo"]), brightness=float(ret.mean()))
        elif name == "patches":
            side += 1
            std = ret.std(axis=1)
            record("patches", photo=rgb(local["photo"]), count=len(ret), heat=std.round(5).tolist())
        elif name in ("one_side", "describe"):
            combined = file.startswith("v06") and name == "describe"
            record("combine" if combined else "pool", pooled=ret.reshape(9, 800).sum(axis=1).tolist())
        elif name == "act":
            score, cells = result(local)
            assert int(score > 0) == ret
            record("answer", 920, cat=int(ret), score=score, cells=cells)
        return capture

    prev = sys.gettrace()
    try:
        sys.settrace(capture)
        frame = input_photo(i, day)
        for engine in policies.values():
            side = 0
            engine.act(frame)
    finally:
        sys.settrace(prev)
    return json.dumps(checkpoints, allow_nan=False)


def predict(i, day):
    frame = input_photo(i, day)
    return [hashlib.sha256(frame.tobytes()).hexdigest(), *[model.act(frame) for model in policies.values()]]


def check(start, end, day):
    return json.dumps([predict(i, day) for i in range(start, end)])
