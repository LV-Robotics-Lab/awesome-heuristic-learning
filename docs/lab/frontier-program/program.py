"""Trusted, bounded numeric language and the public frontier simulation."""

import ast
import operator
import stat
from pathlib import Path
from statistics import fmean

from arena import BUDGET, RAYS, H, W, candidates, scan, world

INPUTS = ("route", "distance", "size", "unknown", "gain", "turn", "remaining", "revisited", "visible")
BINARY = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: lambda a, b: a / b if abs(b) >= 1e-9 else 0.0,
}
COMPARE = {
    ast.Lt: operator.lt,
    ast.LtE: operator.le,
    ast.Gt: operator.gt,
    ast.GtE: operator.ge,
    ast.Eq: operator.eq,
    ast.NotEq: operator.ne,
}
CALLS = {"abs": (1, abs), "max": (2, max), "min": (2, min)}
LIMIT = 1_000_000.0


def expression(node, names, depth=1):
    """Lower an allowlisted expression to numeric operations without executing source."""
    if depth > 14:
        raise ValueError("expression deeper than 14 levels")

    def child(item):
        return expression(item, names, depth + 1)

    if isinstance(node, ast.Name) and node.id in names:
        return lambda env: env[node.id]
    if isinstance(node, ast.Constant) and type(node.value) in (int, float) and 0 <= node.value <= 10000:
        value = float(node.value)
        return lambda env: value
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        operand = child(node.operand)
        return lambda env: -operand(env)
    if isinstance(node, ast.BinOp) and type(node.op) in BINARY:
        op = BINARY[type(node.op)]
        a, b = child(node.left), child(node.right)
        return lambda env: min(LIMIT, max(-LIMIT, op(a(env), b(env))))
    if isinstance(node, ast.IfExp):
        cond = node.test
        if not isinstance(cond, ast.Compare) or len(cond.ops) != 1 or type(cond.ops[0]) not in COMPARE:
            raise ValueError("a condition must be one comparison")
        test = COMPARE[type(cond.ops[0])]
        a, b = child(cond.left), child(cond.comparators[0])
        yes, no = child(node.body), child(node.orelse)
        return lambda env: yes(env) if test(a(env), b(env)) else no(env)
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in CALLS:
        count, fn = CALLS[node.func.id]
        if node.keywords or len(node.args) != count:
            raise ValueError(f"{node.func.id} expects {count} positional arguments")
        args = [child(arg) for arg in node.args]
        return lambda env: fn(*(arg(env) for arg in args))
    raise ValueError(f"unsupported expression on line {node.lineno}")


def parse_score(text):
    if len(text.encode("utf-8")) > 4096:
        raise ValueError("source exceeds 4096 bytes")
    tree = ast.parse(text)
    if sum(1 for _ in ast.walk(tree)) > 128:
        raise ValueError("source exceeds 128 AST nodes")
    if len(tree.body) != 1 or not isinstance(tree.body[0], ast.FunctionDef):
        raise ValueError("expected exactly one def score(...)")
    fn = tree.body[0]
    args = fn.args
    if (
        fn.name != "score"
        or fn.decorator_list
        or fn.returns
        or getattr(fn, "type_params", ())
        or tuple(arg.arg for arg in args.args) != INPUTS
        or any(arg.annotation for arg in args.args)
        or args.posonlyargs
        or args.kwonlyargs
        or args.vararg
        or args.kwarg
        or args.defaults
    ):
        raise ValueError(
            "expected def score(" + ", ".join(INPUTS) + ") without annotations or defaults"
        )
    if len(fn.body) > 9 or not isinstance(fn.body[-1], ast.Return) or fn.body[-1].value is None:
        raise ValueError("use up to 8 assignments and one final return")
    names = set(INPUTS)
    steps = []
    for statement in fn.body[:-1]:
        if (
            not isinstance(statement, ast.Assign)
            or len(statement.targets) != 1
            or not isinstance(statement.targets[0], ast.Name)
        ):
            raise ValueError("only assignments to new local names are allowed")
        name = statement.targets[0].id
        if name in names or name in CALLS:
            raise ValueError(f"cannot overwrite {name}")
        steps.append((name, expression(statement.value, names)))
        names.add(name)
    result = expression(fn.body[-1].value, names)

    def score(values):
        env = dict(zip(INPUTS, values, strict=True))
        for name, value in steps:
            env[name] = value(env)
        return result(env)

    return score


def read_score(path):
    path = Path(path)
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_size > 4096:
        raise ValueError("expected a regular file of at most 4096 bytes")
    return parse_score(path.read_bytes().decode("utf-8"))


def potential(target, known, seen):
    """Count distinct unseen cells behind no observed wall. Actual hidden geometry is unavailable."""
    fog = set()
    for ray in RAYS:
        for dx, dy in ray:
            p = target[0] + dx, target[1] + dy
            if not (0 < p[0] < W - 1 and 0 < p[1] < H - 1):
                break
            if p in seen:
                if p not in known:
                    break
            else:
                fog.add(p)
    return len(fog)


def choose(score, pos, known, seen, heading, visited, remaining, trace):
    ranked = []
    for base, path in candidates(pos, known, seen, heading):
        values = (*base, remaining, sum(q in visited for q in path), potential(path[-1], known, seen))
        ranked.append((score(values), path, values))
    if not ranked:
        return []
    best = max(ranked, key=lambda item: item[0])
    if trace is not None:
        trace.append(
            {
                "at": pos,
                "remaining": remaining,
                "chosen": best[1][-1],
                "options": [
                    {"target": path[-1], "score": value, **dict(zip(INPUTS, features))}
                    for value, path, features in ranked
                ],
            }
        )
    return best[1]


def run(score, family, seed, trace=None):
    free, pos = world(family, seed)
    seen, visited = set(), {pos}
    scan(pos, free, seen)
    known = seen & free
    curve, decisions, heading = [], 0, None
    while len(curve) < BUDGET and len(known) < len(free):
        path = choose(score, pos, known, seen, heading, visited, BUDGET - len(curve), trace)
        if not path:
            break
        decisions += 1
        for q in path[: BUDGET - len(curve)]:
            heading = q[0] - pos[0], q[1] - pos[1]
            pos = q
            visited.add(q)
            scan(pos, free, seen)
            known = seen & free
            curve.append(len(known))
            if len(known) == len(free):
                break
    coverage = len(known) / len(free)
    auc = (sum(curve) + (BUDGET - len(curve)) * len(known)) / (BUDGET * len(free))
    return {
        "family": family,
        "seed": seed,
        "reward": 0.7 * coverage + 0.3 * auc,
        "coverage": coverage,
        "auc": auc,
        "moves": len(curve),
        "decisions": decisions,
        "reachable": len(free),
    }


def evaluate(score, cases):
    rows = [run(score, *case) for case in cases]
    return {k: fmean(row[k] for row in rows) for k in ("reward", "coverage", "auc")}, rows
