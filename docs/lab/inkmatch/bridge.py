"""One Omniglot query and twenty templates. Only decoded pixels reach scoring."""
import ast
import inspect
import io
import json
import sys
from pathlib import Path
from zipfile import ZipFile

import cv2
import numpy as np
import skimage
from js import ink_batch, ink_pixels

ROOT = Path("/ink")
sys.path.insert(0, str(ROOT))
import geometry
import inkmatch as full
import pocket
import trials

cv2.setNumThreads(1)
archives = {}
tool = 3
sys.monitoring.use_tool_id(tool, "InkMatch visits")
watch = {}
current = None


# Optional platform-arithmetic comparison. The normal mode always calls the
# unmodified encoder. The alternate mode replaces only two pow operations in
# geometry.py L25. Source size, points, gallery and scores never enter the table.
numpy_encode = geometry.encode
power_table = None


def arm64_power(span, exponent):
    if exponent == 0.55:
        k = span.astype(np.intp)
        if np.any((k < 1) | (k > 104)) or not np.array_equal(span, k):
            raise ValueError("expected positive integral spans up to 104")
        return power_table[k - 1, 0]
    if exponent == 0.45 and 1 <= span <= 104 and int(span) == span:
        return power_table[int(span) - 1, 1]
    raise ValueError("invalid scale operation")


def comparison_encoder():
    path = Path(geometry.__file__)
    tree = ast.parse(path.read_bytes(), path.name)
    tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef) and f.name == "encode"]
    [fn] = tree.body
    assignment = next(x for x in fn.body if x.lineno == 25)
    assert ast.unparse(assignment) == "scale = np.maximum(size, 1) ** 0.55 * size.max() ** 0.45"

    class TablePower(ast.NodeTransformer):
        def visit_BinOp(self, node):
            if not isinstance(node.op, ast.Pow):
                return self.generic_visit(node)
            return ast.copy_location(
                ast.Call(func=ast.Name(id="arm64_power",ctx=ast.Load()),
                         args=[node.left,node.right],keywords=[]), node)

    TablePower().visit(assignment)
    namespace = dict(vars(geometry),arm64_power=arm64_power)
    exec(compile(ast.fix_missing_locations(tree), path.name, "exec"), namespace)
    return namespace["encode"]


arm_encode = comparison_encoder()


def set_power(use_arm):
    global power_table
    if use_arm and power_table is None:
        power_table = np.fromfile(ROOT/"powers.f32", dtype="<f4").reshape(104,2)
    geometry.encode = arm_encode if use_arm else numpy_encode


def batch(q, g, out, n, m, k, threads):
    return ink_batch(q, g, out, n, m, k, threads)


def browser_backend():
    return batch


# Only replace the private shared-library loader. The original distances()
# does its own shape checks, passes the same raw pointers and checks finiteness.
full._backend = browser_backend


def scorer():
    # Extract the scoring statements verbatim from the two command-line tools.
    # Leave file I/O, split construction, fitting and answer keys outside them.
    ns = dict(np=np, features=full.features, weights=pocket.weights,
              score=full.score, full_weights=full.weights, REVIEW_GAP=pocket.REVIEW_GAP)
    path = ROOT / "fit_pocket.py"
    tree = ast.parse(path.read_bytes(), path.name)
    tree.body = [node for node in tree.body if node.lineno in (12, 15)]
    assert len(tree.body) == 2
    exec(compile(tree, path.name, "exec"), ns)
    path = ROOT / "pocket_eval.py"
    original = ast.parse(path.read_bytes(), path.name)
    for fn, params, lines, result in [
        ("predict","raw, ctx",(76,77,78),"dict(pocket=costs,ink=v1,polynomial=lite)"),
        ("summarize","d",(119,127,128),"(pred, gaps, keep)"),
    ]:
        head = next(x for x in original.body if isinstance(x, ast.FunctionDef) and x.name == fn)
        block = [x for x in head.body if x.lineno in lines]
        assert len(block) == len(lines)
        src = ast.parse("def "+fn+"("+params+"):\n    return "+result)
        ast.increment_lineno(src.body[0].body[0], lines[-1]-1)
        src.body[0].body[0:0] = block
        exec(compile(src,path.name,"exec"),ns)
    return ns["select"], ns["predict"], ns["summarize"]


select, predict, summarize = scorer()


def array(a):
    return np.asarray(a).tolist()


def path(frame):
    result = []
    while frame and frame.f_code in watch:
        result.append(watch[frame.f_code])
        frame = frame.f_back
    return result[::-1]


def call(code, offset, fn, first):
    target = watch.get(getattr(fn, "__code__", None))
    # Include observed calls inside this boundary, not the scalar arithmetic
    # of each point selection, histogram bin or matrix operation.
    if target is None:
        if code is Session.run.__code__:
            return
        target = getattr(fn, "__name__", "")
        if target not in ("imdecode", "skeletonize", "descriptor", "connectedComponents",
                "filter2D", "findContours", "bincount", "einsum", "broadcast_to",
                "stack", "concatenate", "column_stack", "frombuffer", "fromfile",
                "log1p", "argmin", "sort", "diff", "where", "read_bytes", "isfinite"):
            return
    owner = path(sys._getframe(1))
    current.observe(" › ".join(owner+[target]))


def at_line(code, line):
    frame = sys._getframe(1)
    if code is geometry.encode.__code__ and current.querying:
        local = frame.f_locals
        if line == 20:
            y, x = np.nonzero(local["skeleton"])
            current.visit(frame, 19, "skeleton", array(np.column_stack([x,y])))
        elif line == 26:
            current.visit(frame, 25, "scale", [array(local["size"]),array(local["scale"]),
                                                geometry.encode is arm_encode])
        elif line == 28:
            current.visit(frame, 27, "normalize", array(local["xy"]))
        elif line == 39:
            current.visit(frame, 38, "samples", [array(local["p"]),array(local["take"])])
    elif code is pocket.unpack.__code__ and line == 21:
        current.visit(frame, 20, "nibbles", [array(frame.f_locals[k]) for k in ("val","codes")])
    elif code is predict.__code__ and line in (77, 78):
        name, k = ("costs","pocket") if line == 77 else ("v1","full")
        current.visit(frame, line-1, k, array(frame.f_locals[name][0,0]))
    elif code is summarize.__code__:
        if line == 127:
            current.visit(frame, 119, "winners", [int(a[0,0]) for a in frame.f_locals["pred"].values()])
        elif line == 128:
            current.visit(frame, 127, "gap", float(frame.f_locals["gaps"][0,0]))


def entering(code, offset):
    frame = sys._getframe(1)
    local = frame.f_locals
    current.visit(frame.f_back, 33, "invoke", [local[k] for k in ("m","k","threads")])


def returned(code, offset, result):
    frame = sys._getframe(1)
    emit = current.visit
    if code is trials.decode.__code__:
        current.decoded += 1
        if current.decoded == (20 if current.custom else 21):
            emit(frame, 10, "pixels", current.decoded)
    elif code is geometry.encode.__code__ and current.querying:
        emit(frame, 102, "glyph", array(result[0,68:]))
    elif code.co_name == "descriptor" and current.querying:
        emit(frame, 55, "ring", [float(frame.f_locals["rad"]),array(result[0])])
    elif code is trials._encode_images.__code__:
        emit(frame, 40, "gallery", array(result[:,:,:2]))
    elif code is full.distances.__code__:
        if result.shape[1] == 20:
            emit(frame, 37, "pairs", list(result.shape[1:]))
        else:
            emit(frame, 37, "pair", array(result[0,0,0]))
    elif code is full.channels.__code__:
        emit(frame, 44, "channels", array(result[0,0,0,:8]))
    elif code is full.context.__code__:
        emit(frame, 53, "context", array(result[0,0]))
    elif code is full.features.__code__:
        emit(frame, 58, "features", array(result[0,0]))
    elif code is select.__code__:
        emit(frame, 17, "metric", array(result[0,0]))
    elif code is pocket.unpack.__code__:
        emit(frame, 21, "signed", array(result))
    elif code is full.weights.__code__:
        emit(frame, 62, "weights", array(result))
    elif code is full.score.__code__:
        emit(frame, 67, "dot", array(result[0,0]))
    elif code is predict.__code__:
        emit(frame, 78, "lite", array(result["polynomial"][0,0]))
    elif code is summarize.__code__:
        emit(frame, 128, "review", bool(result[2][0,0]))


class Session:
    def __init__(self, source, keys, custom):
        self.source = source
        self.keys = keys
        self.user = custom
        self.custom = custom is not None
        self.calls = {}
        self.rows = []
        self.decoded = 0
        self.querying = False
        self.events = self.run()

    def observe(self, stack):
        self.calls[stack] = self.calls.get(stack,0) + 1

    def visit(self, frame, pos, kind, number):
        self.rows.append([pos, kind, number, " › ".join(path(frame)), list(self.calls.items())])
        self.calls.clear()

    def flush(self, pair=-1):
        rows = self.rows
        self.rows = []
        assert rows
        return json.dumps([pair,rows], separators=(",",":"), allow_nan=False)

    def run(self):
        decoded = [trials.decode(self.source, k) for k in self.keys]
        if self.custom:
            decoded.append(self.user)
        images = np.stack(decoded)
        assert images.shape == (21,105,105) and images.dtype == np.uint8
        ink_pixels(images.ctypes.data, images.size)
        yield self.flush()
        self.querying = True
        self.q = geometry.encode(images[-1])[None,None]
        self.querying = False
        yield self.flush()
        self.g = trials._encode_images(images[:20])[None]
        yield self.flush()
        self.gg = full.distances(self.g,self.g,1)
        self.ctx = full.context(self.gg)
        yield self.flush()
        # Same Cartesian product as trials.compare. A separate call per
        # candidate gives a real suspension point between comparisons.
        raw = []
        for j in range(20):
            raw.append(full.distances(self.q,self.g[:,j:j+1],1))
            yield self.flush(j)
        self.raw = np.concatenate(raw,axis=2)
        self.costs = predict(self.raw,self.ctx)
        yield self.flush()
        self.decision = summarize(self.costs)
        yield self.flush()


for fn, name in [
    (Session.run,"query"), (trials.decode,"decode"), (numpy_encode,"encode"),
    (arm_encode,"encode"), (arm64_power,"arm64_power"),
    (trials._encode_images,"_encode_images"), (full.distances,"distances"),
    (browser_backend,"_backend"), (batch,"batch"), (full.channels,"channels"),
    (full.context,"context"), (full.features,"features"), (select,"select"),
    (pocket.weights,"weights"), (pocket.unpack,"unpack"), (full.weights,"full_weights"),
    (full.score,"score"), (predict,"predict"), (summarize,"summarize"),
]:
    watch[fn.__code__] = name
for code in numpy_encode.__code__.co_consts + arm_encode.__code__.co_consts:
    if getattr(code, "co_name", "") == "descriptor":
        watch[code] = "descriptor"
events = sys.monitoring.events
for event, callback in [(events.LINE,at_line), (events.CALL,call),
                        (events.PY_RETURN,returned),(events.PY_START,entering)]:
    sys.monitoring.register_callback(tool,event,callback)


def tracing(on):
    for code in watch:
        flags = events.CALL | events.PY_RETURN
        if code in (numpy_encode.__code__,arm_encode.__code__,pocket.unpack.__code__,predict.__code__,summarize.__code__):
            flags |= events.LINE
        if code is batch.__code__:
            flags |= events.PY_START
        sys.monitoring.set_local_events(tool, code, flags if on else 0)


def begin(name, selected, input_data):
    global current
    if name not in archives:
        archives[name] = ZipFile(ROOT/name)
    keys = json.loads(selected)
    custom = None
    if input_data is not None:
        custom = np.frombuffer(input_data.to_py(), dtype=np.uint8).reshape(105,105).copy()
    current = Session(archives[name], keys, custom)
    tracing(True)


def advance():
    return next(current.events)


def versions():
    return json.dumps(dict(python=sys.version.split()[0],numpy=np.__version__,
                           cv2=cv2.__version__,skimage=skimage.__version__))
