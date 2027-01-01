"""Local instrumentation. The two upstream modules receive only a binary mask."""
import ast
import csv
import dis
import hashlib
import json
import math
from pathlib import Path
import sys
import types

import numpy as np
import scipy

# Native verification checks every byte against the original LZMA payload.
V_HASH = "e4725b474aaa1a202305268320665659b491c7644e3abd3b05148bea77d96700"
ROOT = Path(__file__).resolve().parent
SOURCES = {}
ASSIGN = {}
MODELS = {}
DATA = {}
EXTRA = {}


def load_source(path, name):
    text = path.read_text(encoding="utf-8")
    SOURCES[name] = text
    for node in ast.walk(ast.parse(text)):
        if isinstance(node, (ast.Assign, ast.AugAssign, ast.AnnAssign)):
            targets = [node.target] if hasattr(node, "target") else node.targets
            keys = ASSIGN.setdefault((name, node.lineno), [])
            for target in targets:
                for item in ast.walk(target):
                    if isinstance(item, ast.Name) and item.id not in keys:
                        keys.append(item.id)
    mod = types.ModuleType(name)
    exec(compile(text, name, "exec"), mod.__dict__)
    return mod


def parameters(base):
    with (base / "results/antenna/stage1.csv").open(encoding="utf-8-sig", newline="") as raw:
        names = list(csv.reader(raw))[1:]
    assert len(names) == 1000 and all(int(a[0]) == j for j, a in enumerate(names))
    v = np.asarray([float(a[3]) for a in names[:993]], dtype="<f8")
    return v, names


def configure(folder):
    base = Path(folder)
    params, names = parameters(base)
    digest = hashlib.sha256(params.tobytes()).hexdigest()
    if digest != V_HASH:
        raise ValueError("H9 parameters")
    first = load_source(base / "src/antenna/stage1.py", "stage1.py")
    if first.V.tobytes() != params.tobytes():
        raise ValueError("H9 binary and CSV differ")
    second = load_source(base / "src/antenna/stage2.py", "stage2.py")
    grader = load_source(ROOT / "score.py", "score.py")
    MODELS.update({9: first, 10: second, 0: grader})
    with np.load(base / "results/antenna/testsets.npz", allow_pickle=False) as archive:
        for name in ("m", "reference", "split", "family"):
            DATA[name] = archive[name]
    assert DATA["m"].shape == (128, 64, 64)
    assert DATA["reference"].shape == (128, 2, 19, 24)
    labels = []
    for i in range(128):
        group = str(DATA["split"][i])
        assert group == ("historical" if i < 64 else "fresh")
        labels.append([group, i % 64, str(DATA["family"][i])])
    # Give the user the decoded V and the IDs and values of every H10 link.
    EXTRA["H9 · V"] = "\n".join(f"{j:3d}  {a[2]:36s} {params[j]!s}" for j, a in enumerate(names[:993]))
    EXTRA["H9 · 7 constants"] = "\n".join(f"{k}  {group}.{name}  {v}" for k, group, name, v in names[993:])
    EXTRA["H10 · 6 shape parameters"] = "\n".join(
        f"{k}  {getattr(second, k)}" for k in ("DELTA","DECAY","ALPHA","TILT","CURVE","STRETCH")
    )
    EXTRA["H10 · C, W"] = "\n".join(
        [f"C[{i:2d}]  {k:11s} {v}" for i, (k, v) in enumerate(second.BOUNDARY.items())] +
        [f"W[{i:3d}]  {k:6d} → {int(second.LINK[i]):2d}  {v}" for i, (k, v) in enumerate(second.LINKS)]
    )
    return json.dumps(dict(labels=labels, source=SOURCES, parameters=EXTRA,
                           decoded="lzma",
                           versions=[sys.version.split()[0], np.__version__, scipy.__version__],
                           digest=digest), allow_nan=False)


def number(x):
    if isinstance(x, complex) or np.iscomplexobj(x):
        return f"{x.real:.5g}{x.imag:+.5g}j"
    return f"{x:.5g}"


def summary(x):
    if isinstance(x, np.ndarray):
        shape = "×".join(map(str, x.shape))
        if not x.size:
            return shape
        return ("[" + shape + "] · " if shape else "") + number(x.flat[0])
    if isinstance(x, (tuple, list, dict)):
        return type(x).__name__ + f"[{len(x)}]"
    if isinstance(x, str):
        return x
    if isinstance(x, (int, float, complex, np.generic)):
        return number(x)
    if hasattr(x, "shape"):
        return type(x).__name__ + " " + "×".join(map(str, x.shape))
    return type(x).__name__


def peak(x):
    return float(np.max(abs(x)))


def block(x):
    # Only for the renderer. The score and native/browser comparisons use float64.
    return np.round(np.asarray(x, dtype=float).ravel(), 8).tolist()


def normalized(x):
    return np.rint(abs(x) * (255 / max(1e-30, peak(x)))).astype(np.uint8).ravel().tolist()


def pattern(field):
    p = np.sum(np.abs(field) ** 2, axis=0)
    return block(p / p.max())


def weighted(mask, v, crop):
    result = np.zeros_like(mask, dtype=float)
    result[crop] = v
    return normalized(result)


def current_view(mask, loc):
    # Diagnostic derived from the same modal components as the standalone current() utility.
    # Its two input arrays live on staggered x/y edges, so pool adjacent
    # squared magnitudes into display cells without changing the solve.
    f = loc["L"] * (loc["h"] / loc["E"])
    jx, jy = [np.tensordot(f, loc[k], axes=1) for k in ("j", "k")]
    intensity = np.zeros((jx.shape[0], jy.shape[1]))
    intensity[:, :-1] += abs(jx)**2
    intensity[:, 1:] += abs(jx)**2
    intensity[:-1, :] += abs(jy)**2
    intensity[1:, :] += abs(jy)**2
    region = np.s_[loc["a"]:loc["e"], loc["c"]:loc["d"]]
    return weighted(mask, np.sqrt(intensity), region)


class Trace:
    """Trace executed Python, including separate resumptions of the kernel generator.

    Line events arrive before a statement. Emit the pending line when its successor
    or return arrives, after any nested functions and their own assignments.
    """
    def __init__(self, mask):
        self.mask = mask
        self.stack = {}
        self.calls = []
        self.events = []
        self.marks = []

    def __call__(self, frame, op, result):
        code = frame.f_code
        file = code.co_filename
        if file not in SOURCES:
            return None
        if op == "call":
            parent = self.stack.get(id(frame.f_back), (-1,))[0]
            cur = len(self.calls)
            self.stack[id(frame)] = [cur, 0]
            name = code.co_qualname.replace(".<locals>.", ".")
            self.calls.append([parent, file, name, len(self.events), None,
                               frame.f_back.f_lineno if parent != -1 else 0])
            args = dict(frame.f_locals)
            info = ", ".join(f"{a}={summary(args[a])}"
                             for a in code.co_varnames[:code.co_argcount] if a in args)
            self.events.append([cur, frame.f_lineno, "in", info])
            if name == "predict":
                self.mark("mask", f"64 × 64   ·   {int(self.mask.sum())} mm²")
        elif op in ("line", "return"):
            cur, n = self.stack[id(frame)]
            leaving = op == "return"
            # CPython 3.12+ inlines comprehensions. Its same-line back edges
            # happen before STORE_FAST and do not complete the assignment.
            if n and not leaving and n == frame.f_lineno:
                return self
            if n:
                local = frame.f_locals
                keys = ASSIGN.get((file, n), [])
                note = "  ·  ".join(k + " = " + summary(local[k]) for k in keys if k in local)
                self.events.append([cur, n, "line", note])
                self.capture(code.co_name, n, local)
            if leaving:
                yielded = dis.opname[code.co_code[frame.f_lasti]] == "YIELD_VALUE"
                data = result[0] if yielded and isinstance(result,tuple) and isinstance(result[0],str) else summary(result)
                self.calls[cur][4] = len(self.events)
                self.events.append([cur, frame.f_lineno, "yield" if yielded else "out", data])
                if code.co_name == "predict":
                    et, ep, p = result
                    self.mark("power", f"P ∈ [{p.min():.4f}, {p.max():.4f}]",
                              pred=block(p), field=[block(et.real), block(et.imag), block(ep.real), block(ep.imag)])
                if file == "score.py":
                    self.mark("result", f"RMSE {result[0]:.5f}   ·   Δφ {result[2]:.2f}°")
                del self.stack[id(frame)]
            else:
                self.stack[id(frame)][1] = frame.f_lineno
        return self

    def mark(self, tag, note, **picture):
        self.marks.append([len(self.events)-1, tag, note, picture])

    def capture(self, fn, n, a):
        # No synthetic calls. Read a copy of a few display quantities at actual
        # assignment boundaries. Only the score() frame has a reference field.
        if fn == "score":
            if n == 9:
                et, ep = a["reference"]
                self.mark("ref", "FDTD  ·  19 × 24", ref=block(a["target"]),
                          targetField=[block(et.real), block(et.imag), block(ep.real), block(ep.imag)])
            if n == 12:
                self.mark("diff", f"max |ΔP| = {peak(a['difference']):.5f}", diff=block(a["difference"]))
            if n == 13:
                self.mark("rmse", f"RMSE = {a['power_rmse']:.5f}", rmse=float(a["power_rmse"]))
            if n == 16:
                self.mark("rel", f"‖ΔE‖ / ‖E‖ = {a['complex_rel']:.2%}", rel=float(a["complex_rel"]))
            if n == 18:
                self.mark("phase", f"Δφ = {a['phase_mae']:.2f}°", phase=float(a["phase_mae"]))
        elif fn == "predict_r":
            if n == 100:
                self.mark("rays", "44 × 64", rays=normalized(a["m"]))
            if n == 106:
                self.mark("echo", f"max |q| = {peak(a['q']):.5f}", rays=None, echo=normalized(a["q"]))
        elif fn == "F":
            branch = int(a["i"])
            if n == 32:
                self.mark("path", f"F({branch})  ·  Σw = {a['w'].sum():.2f}",
                          branch=branch, pixels=normalized(a["w"]), echo=None)
            if n == 59:
                # Show the largest of the 50 candidate spatial modes on this metal.
                modes = a["h"] * a["m"]
                k = np.square(modes).sum(axis=(1,2)).argmax()
                region = np.s_[a["a"]:a["e"], a["c"]:a["d"]]
                self.mark("modes", f"F({branch})  ·  h[{k}] / 50",
                          pixels=weighted(self.mask, modes[k], region))
            if n == 88:
                self.mark("current", f"F({branch})  ·  max |L| = {peak(a['L']):.3f}",
                          pixels=current_view(self.mask, a))
        elif fn == "synthesize":
            if n == 150:
                self.mark("combine", "46  →  2 × 19 × 24", pred=pattern(a["x"]))
            if n == 152:
                self.mark("average", f"{len(a['I'])}  →  2 × 19 × 24", pred=pattern(a["e"]))
            if n == 164:
                self.mark("correct", "31 × 6", pred=pattern(a["e"]))
        elif fn == "schur":
            if n == 85:
                b, interior = a["B"], a["I"]
                self.mark("fold", f"B = {len(b)}  ·  I = {len(interior)}",
                          nodes=b.tolist(), interior=interior.tolist())
            if n == 105:
                shape = a["sol"].shape
                self.mark("inside", f"sol  ·  {shape[0]} × {shape[1]}",
                          inner=normalized(a["sol"][:,-1]))
            if n == 116:
                self.mark("edges", f"n = {len(a['l'])}",
                          edges=[a[key].tolist() for key in ("x2","y2","nx","ny")],
                          nodes=None, interior=None, inner=None)
        elif fn == "assemble" and n == 36:
            kernels = a["kernels"]
            self.mark("terms", f"{len(kernels)} × {len(a['b'])} × {len(a['b'])}",
                      kernels=[[k,peak(v)] for k,v in kernels.items()])
        elif fn == "predict" and n == 17:
            self.mark("load", f"max |A| = {peak(a['A']):.4f}", matrix=normalized(a["A"]))
        elif fn == "predict" and n == 18:
            v = a["v"]
            l, r = a["e"][:2]
            z = (v[l] + v[r]) / 2
            self.mark("voltage", f"max |v| = {peak(v):.4g}", volts=normalized(z), matrix=None,
                      real=block(z.real), imag=block(z.imag))
        elif fn == "predict" and n == 20:
            self.mark("links", f"64 → {len(a['Q'])}  ·  max |Q| = {peak(a['Q']):.4g}",
                      links=normalized(a["Q"]))
        elif fn == "predict" and n == 21:
            self.mark("radiate", f"max |Eθ| = {peak(a['Et']):.5g}", pred=pattern([a["Et"],a["Ep"]]))


def measure(index, version, traced=False):
    if not 0 <= index < 128 or version not in (9, 10):
        raise ValueError("Unknown board or model")
    mask = DATA["m"][index].copy()
    record = Trace(mask) if traced else None
    previous = sys.gettrace()
    try:
        if traced:
            sys.settrace(record)
        prediction = MODELS[version].predict(mask)
        metrics = MODELS[0].score(prediction, DATA["reference"][index])
    finally:
        if traced:
            sys.settrace(previous)
    assert np.array_equal(mask, DATA["m"][index])
    assert all(x.shape == (19, 24) and np.isfinite(x).all() for x in prediction)
    assert all(math.isfinite(x) for x in metrics)
    return prediction, metrics, record


def run(index, version):
    prediction, metrics, trace = measure(index, version, True)
    assert not trace.stack and trace.marks[-1][1] == "result"
    return json.dumps(dict(index=index, version=version, metrics=metrics,
                           mask=trace.mask.ravel().tolist(), calls=trace.calls,
                           marks=trace.marks, events=trace.events),
                      allow_nan=False, separators=(",", ":"))


def evaluate(index, version):
    # Test harness only. Keep all complex samples unrounded for cross-runtime tests.
    (et, ep, p), metrics, _ = measure(index, version)
    return json.dumps([*metrics, np.stack([et.real, et.imag, ep.real, ep.imag, p]).ravel().tolist()],
                      allow_nan=False, separators=(",", ":"))
