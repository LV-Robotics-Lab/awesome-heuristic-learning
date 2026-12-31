"""Report completed OCR expressions. Neither the pixels nor any decision are fitted here."""
import base64
import json
import math
import sys
import types
from collections import Counter
from pathlib import Path

import js
from pyodide.ffi import run_sync

ROOT = Path("/reader")
sys.path.insert(0, str(ROOT))
import ocr, detect, read, glyph, crop
import cv2, numpy as np, PIL
from PIL import Image

def inspect_weight(name, i, j, template):
    b = banks[name]
    i = int(i) % len(b.abc)
    j = int(j) % len(b.w)
    t = int(template) % len(b.bank)
    row = t * len(b.abc) + i
    return json.dumps(dict(name=name, i=i, j=j, template=t, char=b.abc[i],
                           linear=float(b.w[j, i]), geometry=b.geom[i].tolist(),
                           packed=int(b.bank[t, i, j]), row=row,
                           kernel=None if b.large else float(b.kernel[row, i])))


def binary(mask):
    h, w = mask.shape
    return [w, h, base64.b64encode(np.packbits(mask)).decode("ascii")]


def raster(a):
    a = np.ascontiguousarray(a)
    return [*a.shape, base64.b64encode(a).decode("ascii")]


def frame_info(f):
    return f.f_code.co_filename.split("/")[-1][:-3], f.f_code.co_name


def region(x, y, m):
    return [int(x), int(y), int(x + m.shape[1]), int(y + m.shape[0])]


def top(abc, ids, scores, limit=5):
    order = np.argsort(-scores, kind="stable")[:limit]
    return [[abc[int(ids[j])], float(scores[j]), int(ids[j])] for j in order]


# Each key is an actual statement in the pinned six-module release.
# The LINE event arrives just before a statement. Report its value only at
# the next event in the same frame, after that statement has completed.
STOP = {
    "detect": {33: "otsu", 50: "bands", 189: "groups"},
    "ocr": {75: "retry", 81: "reread", 90: "masks", 93: "cropmodel",
            104: "candidate", 120: "regions", 124: "auto", 125: "model",
            128: "rotation", 146: "line", 153: "word", 154: "refine", 164: "kept"},
    "read": {39: "parts", 72: "linear", 74: "short", 79: "template",
             84: "rbf", 93: "adjust", 108: "matrix", 117: "extend",
             124: "trial", 126: "update", 131: "path", 150: "choose", 151: "labels"},
    "glyph": {19: "tile", 25: "orient", 26: "density"},
}
# In a browser without WebAssembly stack switching, add only coroutine
# suspension sites. Preserve all original expressions, spans and return
# values. No branch is emulated, and no next step is precomputed.
if not js.suspending:
    import ast

    AWAITED = {
        "ocr": {"read_image", "crop", "looks_han", "refine", "read"},
        "read": {"graph", "decode", "score"},
        "detect": {"_page", "detect"},
        "glyph": {"feature"},
    }

    async def checkpoint(tag, line, value=None):
        if tag != "detected" or detect_only:
            msg = packet(tag, sys._getframe(1), line, value)
            if msg and not await js.stop(msg):
                raise Interrupted()
        return value

    class Suspend(ast.NodeTransformer):
        def __init__(self, module):
            self.module = module
            self.fn = None

        def visit_FunctionDef(self, node):
            if self.fn or node.name not in AWAITED.get(self.module, ()):
                return node
            self.fn = node.name
            result = self.generic_visit(node)
            self.fn = None
            fields = {k:getattr(result,k) for k in result._fields}
            return ast.copy_location(ast.AsyncFunctionDef(**fields),node)

        def visit_Call(self, node):
            if not self.fn:
                return node
            if self.fn == "decode" and node.lineno == 104 and isinstance(node.func,ast.Name) and node.func.id == "list":
                sequence = ast.ListComp(elt=ast.Name("_item",ast.Load()),generators=[
                    ast.comprehension(target=ast.Name("_item",ast.Store()),iter=node.args[0],ifs=[],is_async=1)])
                return ast.copy_location(sequence,node)
            call = self.generic_visit(node)
            if ((isinstance(node.func,ast.Name) and node.func.id in
                    {"crop","looks_han","refine","detect","_page","feature","decode"})
                or (isinstance(node.func,ast.Attribute) and node.func.attr == "score")):
                return ast.copy_location(ast.Await(call),node)
            return call

        def visit_Return(self, node):
            original = self.generic_visit(node)
            event = {"read_image":"input","read":"done","detect":"detected"}.get(self.fn)
            if event:
                original.value = self.probe(node,event,original.value)
            return original

        @staticmethod
        def probe(node, event, data=None):
            args=[ast.Constant(event),ast.Constant(node.lineno)]
            if data is not None:
                args.append(data)
            call=ast.Call(ast.Name("_checkpoint",ast.Load()),args,[])
            return ast.copy_location(ast.Await(call),node)

        def visit(self, node):
            result = super().visit(node)
            if self.fn and isinstance(node,(ast.Assign,ast.AugAssign,ast.Expr)):
                event = STOP.get(self.module,{}).get(node.lineno)
                if event:
                    return [result,ast.copy_location(ast.Expr(self.probe(node,event)),node)]
            return result

    for module in ("glyph","detect","read","ocr"):
        path = str(ROOT/(module+".py"))
        tree = Suspend(module).visit(ast.parse(Path(path).read_text(),path))
        context = vars(sys.modules[module])
        context["_checkpoint"] = checkpoint
        exec(compile(ast.fix_missing_locations(tree), path, "exec"), context)


# Loading these immutable inference indexes before the first private input
# also makes the exact stored numbers available in the inspection panel.
banks = {name: ocr.bank(name) for name in ("han", "latin", "extra")}
names = {id(b): name for name, b in banks.items()}
models = {
    name: dict(classes=len(b.abc), shape=list(b.bank.shape), kernel=list(b.kernel.shape))
    for name, b in banks.items()
}
samples = [p.name for p in ROOT.glob("*.png")]


LIVE = ("ocr", "read", "detect", "glyph", "crop")
mon = sys.monitoring
TOOL = 3
mon.use_tool_id(TOOL, "reading-stages")
ev = mon.events
codes = set()
traced = set()
pending = {}
calls = Counter()
cv_names = {id(obj): name for name, obj in vars(cv2).items() if callable(obj)}
counts = Counter()
MAX_DETAIL = 720


def register(code):
    if code in codes or not code.co_filename.startswith("/reader/"):
        return
    codes.add(code)
    if code.co_name not in ("<genexpr>", "<listcomp>", "<lambda>"):
        traced.add(code)
    for child in code.co_consts:
        if isinstance(child, types.CodeType):
            register(child)


def register_modules():
    for name in LIVE:
        for obj in vars(sys.modules[name]).values():
            if hasattr(obj, "__code__"):
                register(obj.__code__)
            if isinstance(obj, type) and obj.__module__ in LIVE:
                for method in vars(obj).values():
                    if hasattr(method, "__code__"):
                        register(method.__code__)


def owner(f):
    frames = []
    while f and f.f_code in codes:
        if f.f_code in traced:
            frames.append(f.f_code.co_qualname.replace(".<locals>.", "."))
        f = f.f_back
    return " › ".join(reversed(frames))


def record(key):
    if not key:
        return
    counts[key] += 1
    calls[key] += 1


def entered(code, offset):
    record(owner(sys._getframe(1)))


def invoked(code, offset, fn, arg0):
    if id(fn) in cv_names:
        record(owner(sys._getframe(1)) + " › cv2." + cv_names[id(fn)])


def ranked(f, scores, ids=None, count=5):
    d = f.f_locals
    bank = d["self"]
    # Bank.score gets a view of up to 96 descriptors. Locate its first
    # corresponding span, including on later batches of a long word.
    parent = f.f_back
    while parent is not None and parent.f_code.co_name != "decode":
        parent = parent.f_back
    outer = parent.f_locals
    start = (d["f"].ctypes.data - outer["feats"].ctypes.data) // outer["feats"].strides[0]
    span = list(outer["edges"][start][:2])
    if ids is None:
        ids = np.arange(len(bank.abc))
    return dict(ranks=top(bank.abc, ids, scores, count), bank=names[id(bank)], span=span,
                feature=raster(d["f"][0]), features=d["f"].shape[1], classes=len(bank.abc), batch=len(d["f"]))


def snapshot(tag, f, value):
    d = f.f_locals
    if tag == "input":
        return dict(gray=raster(value), size=[value.shape[1], value.shape[0]])
    if tag == "otsu":
        return dict(mask=binary(d["mask"]), count=int(d["mask"].sum()))
    if tag == "bands":
        return dict(bands=d["bands"], height=float(d["size"]), mask=binary(d["mask"]))
    if tag == "groups":
        return dict(mask=binary(d["mask"]), count=len(d["groups"]), bright=d["bright"])
    if tag == "regions":
        return dict(regions=[region(*row) for row in d["lines"]], page=d["page"])
    if tag == "auto":
        return dict(han=bool(d["han"]))
    if tag in ("model", "cropmodel"):
        b, extra = d["model"]
        return dict(bank=names[id(b)], classes=len(b.abc), extra=len(extra[1]) if extra else 0)
    if tag == "rotation":
        return dict(changed=bool(d["rotated"]))
    if tag == "line":
        return dict(box=None if d["inv"] is not None else region(d["x"],d["y"],d["ink"]),
                    ink=binary(d["ink"]))
    if tag == "word":
        x, y = d["x"]+d["l"]+d["i"], d["y"]+d["j"]
        return dict(box=None if d["inv"] is not None else region(x,y,d["m"]),ink=binary(d["m"]))
    if tag == "masks":
        return dict(count=len(d["masks"]), ink=binary(d["masks"][0]) if d["masks"] else None)
    if tag == "candidate":
        return dict(text=d["text"], merit=float(d["merit"]), value=float(d["score"]))
    if tag == "retry":
        return dict(ink=binary(d["opts"][0]), value=float(d["p"]))
    if tag == "reread":
        return dict(text=d["candidate"], value=float(d["q"]))
    if tag == "refine":
        return dict(text=d["txt"], value=float(d["s"]))
    if tag == "kept":
        return dict(row=d["out"][-1])
    if tag == "parts":
        return dict(parts=d["parts"], ink=binary(d["m"]), large=bool(d["square"]))
    if tag in ("tile","orient","density"):
        parent = f.f_back
        if parent.f_code.co_name != "graph" or parent.f_locals["i"] or parent.f_locals["j"]:
            return
        a = d[{"tile":"tile","orient":"edges","density":"density"}[tag]]
        return dict(plane=raster(a), shape=list(a.shape))
    if tag == "matrix":
        return dict(shape=list(d["feats"].shape), feature=raster(d["feats"][0]))
    if tag == "linear":
        return ranked(f,d["linear"][0])
    if tag == "short":
        ids = d["ids"][0]
        return ranked(f,d["linear"][0,ids],ids,len(ids))
    if tag == "template":
        return ranked(f,d["score"][0],d["ids"][0])
    if tag == "rbf":
        return ranked(f,d["kernel"][0])
    if tag == "adjust":
        return ranked(f,d["score"][0])
    if tag == "extend":
        return dict(ranks=top(d["abc"],d["ids"][0],d["scores"][0]), count=len(d["keep"]),
                    feature=raster(d["feats"][0]))
    if tag in ("trial","update"):
        k,i,j = d["k"],d["i"],d["j"]
        previous = d["dp"][j]
        info = dict(k=k, i=i, j=j, cost=d["cost"], proposal=d["v"],
                    best=previous if math.isfinite(previous) else None,
                    penalty=1.007 if d["bank"].large else .94)
        if tag == "trial":
            info.update(ranks=top(d["abc"],d["ids"][k],d["scores"][k]),
                        feature=raster(d["feats"][k]), prefix=float(d["dp"][i]))
        return info
    if tag == "path":
        return dict(path=[list(d["edges"][k][:2]) for k in d["seq"]],
                    value=float(d["dp"][-1]))
    if tag == "choose":
        return dict(picks=top(d["abc"],d["ids"][d["seq"][0]],d["s"][0]),
                    feature=raster(d["feats"][d["seq"][0]]))
    if tag == "labels":
        return dict(text=d["text"])
    if tag == "done":
        return dict(rows=value, counts=counts, compact=limited)
    if tag == "detected":
        return dict(rows=[dict(box=region(*row)) for row in value[0]], counts=counts, compact=limited)
    raise ValueError("Unknown event")


class Interrupted(Exception):
    pass


def packet(tag,f,line,value=None):
    global events, limited
    if tag not in ("done","detected") and events>=MAX_DETAIL:
        limited=True
        return
    fields = snapshot(tag,f,value)
    if fields is None:
        return
    events+=1
    msg = dict(tag=tag, module=frame_info(f)[0], number=line, owner=owner(f),
               calls=list(calls.items()), data=fields)
    calls.clear()
    return json.dumps(msg,ensure_ascii=False,allow_nan=False,separators=(",",":"))


def present(tag,f,line,value=None):
    msg = packet(tag,f,line,value)
    if msg and not run_sync(js.stop(msg)):
        raise Interrupted()


def drain(f):
    prior = pending.pop(id(f),None)
    if prior:
        present(prior[0],f,prior[1])


def before(code, line):
    f = sys._getframe(1)
    drain(f)
    tag = STOP.get(frame_info(f)[0],{}).get(line)
    if tag:
        pending[id(f)] = (tag,line)


def returned(code, offset, value):
    f = sys._getframe(1)
    drain(f)
    if code.co_name == "read_image":
        present("input",f,16,value)
    elif code.co_qualname == "OCR.read":
        present("done",f,f.f_lineno,value)
    elif detect_only and code.co_name == "detect":
        present("detected",f,f.f_lineno,value)


def enable(active):
    for code in traced:
        flags = ev.PY_START | ev.CALL
        if js.suspending and code.co_filename.split("/")[-1][:-3] in STOP:
            flags |= ev.LINE | ev.PY_RETURN
        mon.set_local_events(TOOL, code, flags if active else 0)


def start(sample, language, rules):
    global events, limited, detect_only
    path = ROOT/sample if sample in samples else Path("/input")
    if language not in ("cn","en","auto",*ocr.LANGS) or rules not in ("page","line","detect"):
        raise ValueError("Unknown selection")
    with Image.open(path, formats=("PNG","JPEG")) as image:
        w,h = image.size
        if min(w,h)<2 or max(w,h)>2400 or w*h>1_500_000 or getattr(image,"n_frames",1)!=1:
            raise ValueError("Use a smaller still image")
    events,limited,detect_only=0,False,rules=="detect"
    pending.clear()
    counts.clear()
    calls.clear()
    enable(True)
    return path


def process_image(sample, language, rules):
    path = start(sample, language, rules)
    try:
        a = ocr.read_image(path)
        if detect_only:
            pieces,_ = detect.detect(a,language=="cn")
            rows = [dict(box=region(*item)) for item in pieces]
        else:
            rows = ocr.OCR().read(a,one_line=rules=="line",language=language)
        return json.dumps(rows,ensure_ascii=False,allow_nan=False)
    except Interrupted:
        return "[]"
    finally:
        enable(False)
        pending.clear()


async def process_async(sample, language, rules):
    path = start(sample, language, rules)
    try:
        a = await ocr.read_image(path)
        if detect_only:
            pieces,_ = await detect.detect(a,language=="cn")
            rows = [dict(box=region(*item)) for item in pieces]
        else:
            rows = await ocr.OCR().read(a,one_line=rules=="line",language=language)
        return json.dumps(rows,ensure_ascii=False,allow_nan=False)
    except Interrupted:
        return "[]"
    finally:
        enable(False)
        pending.clear()


register_modules()
mon.register_callback(TOOL,ev.PY_START,entered)
mon.register_callback(TOOL,ev.CALL,invoked)
mon.register_callback(TOOL,ev.LINE,before)
mon.register_callback(TOOL,ev.PY_RETURN,returned)
json.dumps(dict(python=sys.version.split()[0],opencv=cv2.__version__,numpy=np.__version__,
                pillow=PIL.__version__,models=models,samples=samples,mode='frames' if js.suspending else 'await'))
