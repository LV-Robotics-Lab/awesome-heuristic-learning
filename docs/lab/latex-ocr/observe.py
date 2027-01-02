"""Collect checkpoints in the pinned Python code, without modifying the recognizer."""
import base64
import json
import sys

import numpy as np

from latex_ocr import LaTeXOCR, read_image

ocr = LaTeXOCR()
modules = {"latex_ocr", "parse", "segment", "bank", "glyph"}


def plane(img):
    return [img.shape[1], img.shape[0], base64.b64encode(img.tobytes()).decode()]


def rect(a):
    return [int(x) for x in (a.x, a.y, a.w, a.h)]


def candidates(scores):
    if scores is None:
        return []
    return [[ocr.bank.tokens[i], round(float(scores[i]), 5)] for i in np.argsort(-scores)[:3]]


def symbol(a):
    return dict(box=rect(a), mask=plane(a.mask.astype(np.uint8)), token=a.token, kind=a.kind, scores=candidates(a.scores_vec))


def recognize(path):
    events = []
    n_features = n_scores = n_compared = 0

    def collect(f, event, ret):
        nonlocal n_features, n_scores, n_compared
        name = f.f_code.co_name
        if event == "call":
            if f.f_globals.get("__name__") not in modules or name not in (
                "read_image", "preprocess", "extract_atoms", "feature",
                "score_intrinsic", "_parse_region", "read"
            ):
                return None
            f.f_trace_lines = name == "extract_atoms"
            return collect

        def snapshot(kind, delay, **values):
            if len(events) >= 600:
                raise ValueError("complex")
            stack, frame = [], f
            while frame and frame.f_globals.get("__name__") in modules:
                stack.append(frame.f_code.co_name)
                frame = frame.f_back
            events.append(dict(kind=kind, delay=delay, source=f.f_globals["__name__"]+".py",
                               line=201 if kind == "components" else f.f_lineno, stack=stack[::-1], **values))

        if event == "line" and f.f_lineno == 202:
            stats = f.f_locals["stats"][1:]
            if len(stats) > 260:
                raise ValueError("complex")
            snapshot("components", 610, boxes=stats[:, :4].tolist())
        if event != "return" or ret is None:
            return collect

        d = f.f_locals
        if name == "read_image":
            snapshot("input", 520, image=plane(ret))
        elif name == "preprocess":
            if not ret[0].any():
                raise ValueError("empty")
            snapshot("mask", 510, image=plane(ret[0]), scale=ret[1])
        elif name == "feature":
            n_features += 1
            # The main batch extracts one descriptor per unlabelled glyph.
            # Split candidates can share regions. Don't assign them a false box.
            caller = f.f_back
            if caller.f_lineno == 366 and caller.f_code.co_name == "_process_atom_pool":
                a = caller.f_locals.get("a")
                if a is not None and a.mask is d["ink"]:
                    snapshot("feature", 95, box=rect(a), vector=[round(float(x), 5) for x in ret],
                             tile=plane((255 * d["tile"]).astype(np.uint8)))
        elif name == "score_intrinsic":
            n_scores += 1
            n_compared += len(ret[0])
            if len(ret[0]) > 1 or n_scores <= 8:
                snapshot("scores", 360, count=len(ret[0]), scores=candidates(ret[0][0]),
                         samples=len(ocr.bank.basis), classes=ocr.bank.n_classes)
        elif name == "extract_atoms":
            if not ret[0]:
                raise ValueError("empty")
            if sum(a.mask.size for a in ret[0]) > 4000000:
                raise ValueError("complex")
            snapshot("symbols", 880, symbols=[symbol(a) for a in ret[0]], em=float(ret[1]),
                     descriptors=n_features, batches=n_scores, rows=n_compared)
        elif name == "_parse_region" and ret:
            snapshot("region", 410, boxes=[rect(a) for a in d["atoms"]],
                     tex=ret, depth=d["depth"], role=d["role"])
        elif name == "read":
            if not ret:
                raise ValueError("empty")
            snapshot("latex", 0, tex=ret)
        return collect

    previous = sys.gettrace()
    try:
        sys.settrace(collect)
        ocr.read(read_image(path), compact=True)
    finally:
        sys.settrace(previous)
    return json.dumps(events, ensure_ascii=False, allow_nan=False)
