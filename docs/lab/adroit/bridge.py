"""Pause between completed assignments in the two pinned Adroit policies."""
import ast
import json
import sys

import numpy as np
from js import adroit_enter
from door import finger

# Position in the signed source -> locals to display at that point.
# Every yield follows an assignment, including conditional replacements of hand.
MARKS = {
    "relocate": {
        16: "self.phase", 17: "vx, vy, vz", 21: "offset", 26: "self.start",
        27: "self.phase, delay", 30: "ex, ey, ez", 33: "ex, ey, ez",
        34: "hand[1:4]", 36: "hand[1:4]", 39: "hand[1:4]",
        41: "ax", 46: "arm[:4]",
    },
    "hammer": {
        12: "nail", 18: "ax, ay, *wr", 24: "ax, ay, *wr",
        27: "ax", 28: "ay", 31: "curl",
    },
}


class Checkpoints(ast.NodeTransformer):
    def __init__(self, marks):
        self.marks = marks
        self.inserted = set()

    def visit_Assign(self, node):
        n = node.lineno
        if n not in self.marks:
            return node
        self.inserted.add(n)
        # Attach to this exact statement in its original conditional suite.
        value = ast.parse(f"({self.marks[n]},)", mode="eval").body
        ast.increment_lineno(value, n - 1)
        msg = ast.Tuple([ast.Constant(n), value], ctx=ast.Load())
        mark = ast.copy_location(ast.Expr(ast.Yield(msg)), node)
        return [node, mark]


mon = sys.monitoring
tool = mon.PROFILER_ID
mon.use_tool_id(tool, "Adroit controller viewer")
lines = []
raw_policy = None


def visit(code, line):
    if line > 0:
        lines.append(-line if code is finger.__code__ else line)


def enter(code, offset):
    adroit_enter("finger")


def prepare(task, text, compare=False):
    global policy, raw_policy
    filename = task + ".py"
    cls = task.title()
    if compare:
        direct = {"__package__": ""}
        exec(compile(text, filename, "exec"), direct)
        raw_policy = direct[cls]
    tree = ast.parse(text, filename=filename)
    method = next(node for node in ast.walk(tree)
                  if isinstance(node, ast.FunctionDef) and node.name == "__call__")
    changes = Checkpoints(MARKS[task])
    changes.visit(method)
    if changes.inserted != set(MARKS[task]):
        raise RuntimeError("Source does not match the checkpoint map")
    ns = {"__package__": ""}
    exec(compile(ast.fix_missing_locations(tree), filename, "exec"), ns)
    policy = ns[cls]
    mon.register_callback(tool, mon.events.LINE, visit)
    mon.register_callback(tool, mon.events.PY_START, enter)
    mon.set_local_events(tool, policy.__call__.__code__, mon.events.LINE)
    mon.set_local_events(tool, finger.__code__, mon.events.LINE | mon.events.PY_START)


def restart(revision):
    global actor, reference, frame
    actor = policy(revision)
    reference = raw_policy(revision) if raw_policy else None
    frame = None
    lines.clear()


def begin(obs, t):
    global frame, expected
    if frame is not None:
        raise RuntimeError("The previous controller decision is still suspended")
    vector = np.asarray(obs.to_py(), dtype=np.float64)
    if reference is not None:
        # The comparison call runs only in the separate verification harness.
        mon.set_local_events(tool, finger.__code__, 0)
        try:
            expected = reference(vector.copy(), t)
        finally:
            mon.set_local_events(tool, finger.__code__, mon.events.LINE | mon.events.PY_START)
    frame = actor(vector, t)


def advance():
    global frame
    lines.clear()
    try:
        number, values = next(frame)
    except StopIteration as stop:
        frame = None
        number, values = 0, stop.value
        if reference is not None and not np.array_equal(values, expected):
            raise ValueError("Checkpoints changed an action")
    numbers = np.asarray(values, dtype=np.float64).reshape(-1).tolist()
    return json.dumps((number, numbers, lines), allow_nan=False, separators=(",", ":"))
