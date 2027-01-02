"""Observe the upstream validator and flight without changing a score or map."""
import ast
from contextlib import contextmanager
import hashlib
import json
from pathlib import Path
import sys

import arena
import program

_bundle = json.loads(Path(__file__).with_name("programs.json").read_text())
PROGRAMS = _bundle["programs"]
CASES = [tuple(c) for panel in _bundle["cases"] for c in panel]
assert tuple(CASES[:12]) == arena.DEV
assert all(hashlib.sha256(s.encode()).hexdigest() == k for k, s in PROGRAMS.items())


def cell(q):
    return q[1] * arena.W + q[0]


@contextmanager
def hooks(changes):
    original = [(module, name, getattr(module, name)) for module, name, _ in changes]
    try:
        for module, name, observed in changes:
            setattr(module, name, observed)
        yield
    finally:
        for module, name, handler in original:
            setattr(module, name, handler)


def error_info(error):
    # The validator exposes a statement or an expression at the point of rejection.
    frames = []
    tb = error.__traceback__
    node = None
    while tb:
        frame = tb.tb_frame
        if frame.f_globals is vars(program):
            frames.append([frame.f_code.co_name, tb.tb_lineno])
            loc = frame.f_locals
            node = loc.get("node") or loc.get("statement") or loc.get("item") or loc["fn"].body[-1]
        tb = tb.tb_next
    return dict(message=str(error), frames=frames, line=node.lineno,
                col=node.col_offset, kind=type(node).__name__)


def calculate(key, index):
    """Return recorded stops from one run. All inputs select a pinned entry."""
    source = PROGRAMS[key]
    family, seed = CASES[index]
    if index < 0:
        raise ValueError("Map index")
    expression = program.expression
    rows, terms, checked = [], [], []

    def expression_hook(node, names, depth=1):
        # Wrap the closures from the original parser. A conditional executes
        # only its selected operand. Unused branches never appear in terms.
        call = expression(node, names, depth)
        statement = depth == 1
        if statement:
            context = sys._getframe(1).f_locals
            item = context["fn"].body[-1]
            if sys._getframe(1).f_lineno == 107:
                item = context["statement"]
            target = item.targets[0].id if isinstance(item, ast.Assign) else "return"
            line = item.lineno
            checked.append([line, target])
        spot = (node.lineno, node.col_offset, node.end_col_offset, call.__code__.co_firstlineno, depth)

        def record(env):
            value = call(env)
            terms.append((*spot, value))
            if statement:
                rows.append([line, target, value, terms.copy()])
                terms.clear()
            return value

        return record

    with hooks([(program, "expression", expression_hook)]):
        try:
            score = program.parse_score(source)
        except ValueError as exc:
            return dict(error=error_info(exc), checked=checked)

    world, scan, candidates = program.world, program.scan, program.candidates
    choose, potential, bfs = program.choose, program.potential, arena.bfs
    searches, scans, decisions, upstream = [], [], [], []
    blank, reachable = [], []
    fields = []

    def bfs_hook(pos, free):
        parent, dist = bfs(pos, free)
        searches.append([cell(pos), len(dist)])
        return parent, dist

    def world_hook(*args):
        free, pos = world(*args)
        reachable.extend(sorted(map(cell, free)))
        blank.extend(searches)
        searches.clear()
        return free, pos

    def scan_hook(pos, free, seen):
        before = seen.copy()
        scan(pos, free, seen)
        scans.append([cell(pos), sorted(map(cell, seen - before)), len(seen & free)])

    def candidates_hook(*args):
        options = candidates(*args)
        d = decisions[-1]
        d["paths"] = [list(map(cell, path)) for _, path in options]
        d["search"] = searches.pop()
        return options

    def potential_hook(target, known, seen):
        value = potential(target, known, seen)
        fields.append([cell(target), value])
        return value

    def score_hook(values):
        row = decisions[-1]
        target, visible = fields.pop()
        assert target == row["paths"][len(row["options"])][-1] and visible == values[-1]
        result = score(values)
        assert not terms and rows[-1][2] == result
        row["options"].append([values, result, rows.copy()])
        rows.clear()
        return result

    def choose_hook(*args):
        d = dict(at=len(scans) - 1, options=[], best=None)
        decisions.append(d)
        route = choose(*args)
        if route:
            # Keep the actual chosen path, including ties. Never rank in JS.
            d["best"] = d["paths"].index(list(map(cell, route)))
        return route

    with hooks([(program, "world", world_hook), (arena, "bfs", bfs_hook),
                (program, "scan", scan_hook), (program, "candidates", candidates_hook),
                (program, "choose", choose_hook), (program, "potential", potential_hook)]):
        result = program.run(score_hook, family, seed, upstream)

    assert result["moves"] == len(scans) - 1 and result["reachable"] == len(reachable)
    assert result["decisions"] == len(upstream)
    assert not fields and not searches
    # Independently check recorded policy calls against the authors’ optional trace.
    for d, tr in zip((d for d in decisions if d["best"] is not None), upstream, strict=True):
        assert scans[d["at"]][0] == cell(tr["at"])
        assert d["paths"][d["best"]][-1] == cell(tr["chosen"])
        assert tr["remaining"] == arena.BUDGET - d["at"]
        for path, (values, rank, _), item in zip(d["paths"], d["options"], tr["options"], strict=True):
            assert item["score"] == rank and path[-1] == cell(item["target"])
            assert values == tuple(item[k] for k in program.INPUTS)
    return dict(free=reachable, regions=blank, checked=checked, scans=scans,
                decisions=decisions, result=result)


def encode(value):
    return json.dumps(value, allow_nan=False, separators=(",", ":"))


def episode(key, index):
    return encode(calculate(key, index))


def audit(key, start, count):
    """No published scores enter this function. Hash entire traces including numeric operands."""
    try:
        plain = program.parse_score(PROGRAMS[key])
    except ValueError as exc:
        failure = calculate(key, start)
        assert failure["error"]["message"] == str(exc)
        return encode(failure)
    digest = hashlib.sha256()
    results = []
    for index in range(start, start + count):
        observed = calculate(key, index)
        row = program.run(plain, *CASES[index])
        assert observed["result"] == row
        digest.update(encode(observed).encode())
        digest.update(b"\n")
        results.append(row)
    return encode(dict(rows=results, digest=digest.hexdigest()))
