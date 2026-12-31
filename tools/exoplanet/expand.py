"""Lift original NumPy expressions to named temporaries in evaluation order.

For all four sources, inlining those temporaries must reconstruct the original
AST exactly, including the original order of products, divisions and sums.
"""
import ast
import copy


def chain(expr, operators):
    """Peel only the left spine. A right child remains one intact operand."""
    if isinstance(expr, ast.BinOp) and isinstance(expr.op, operators):
        yield from chain(expr.left, operators)
        yield expr.op, expr.right
    else:
        yield None, expr


def expand(source):
    tree = ast.parse(source)
    lines, sites, temps = [], [], {}
    basic = len(source) == 141

    def push(line, kind, target, raw, **extra):
        lines.append(line)
        node = stmt
        if kind in ("term", "factor"):
            node = list(chain(stmt.value.left, (ast.Mult, ast.Div) if basic else (ast.Add, ast.Sub)))[extra["i"]][1]
        elif kind == "pick":
            node = stmt.value.comparators[0]
        elif kind == "feature":
            node = stmt.value.slice.elts[extra["i"]]
        elif kind in ("centers", "centered", "gains", "scaled"):
            op = stmt.value.args[0]
            node = {"centers": op.left.right, "centered": op.left, "gains": op.right, "scaled": op}[kind]
        start, end = node.col_offset, node.end_col_offset
        if kind == "features":
            end = stmt.value.slice.elts[0].col_offset
        if kind == "pick" or extra.get("symbol"):
            start -= 1
        if kind == "setup" or basic and kind == "dL":
            start = 0
        assert source.isascii() and 0 <= start < end <= len(source.splitlines()[raw-1])
        sites.append(dict(pos=len(lines), raw=raw, span=[start, end], kind=kind, name=target, **extra))

    def assign(name, expr, kind, raw, **extra):
        push(name + " = " + ast.unparse(expr), kind, name, raw, **extra)
        temps[name] = copy.deepcopy(expr)
        return ast.Name(id=name, ctx=ast.Load())

    aliases = []
    for stmt in tree.body:
        if isinstance(stmt, ast.ImportFrom):
            lines.append(ast.unparse(stmt))
            continue
        raw = stmt.lineno
        name = ast.unparse(stmt.target if isinstance(stmt, ast.AugAssign) else stmt.targets[0])
        if name == "p":
            op = stmt.value
            assert isinstance(op.ops[0], ast.Gt) and len(op.comparators) == 1
            threshold = ast.literal_eval(op.comparators[0])
            prev = None
            for j, (sign, term) in enumerate(chain(op.left, (ast.Mult, ast.Div) if basic else (ast.Add, ast.Sub))):
                expr = term if sign is None else ast.BinOp(left=prev, op=sign, right=term)
                prev = assign("r" + str(j + 1), expr, "factor" if basic else "term", raw,
                              i=j, symbol={None:"", ast.Mult:"×", ast.Div:"÷", ast.Add:"+", ast.Sub:"−"}[
                                  type(sign) if sign else None], part=ast.unparse(term))
            push("p = " + prev.id + " > " + ast.unparse(op.comparators[0]), "pick", "p", raw,
                 score=prev.id, threshold=threshold)
            continue
        if name == "X":
            xs = stmt.value.slice.elts
            assert len(xs) == 14
            pieces = [assign("x" + str(i + 1), elem, "feature", raw, i=i) for i, elem in enumerate(xs)]
            view = copy.deepcopy(stmt.value)
            view.slice.elts = pieces
            push("X = " + ast.unparse(view), "features", name, raw)
            continue
        if isinstance(stmt.targets[0] if isinstance(stmt, ast.Assign) else stmt.target, ast.Tuple):
            rhs = copy.deepcopy(stmt.value)
            scale = rhs.args[0]
            diff = scale.left
            diff.right = assign("centers", diff.right, "centers", raw)
            scale.left = assign("centered", diff, "centered", raw)
            scale.right = assign("gains", scale.right, "gains", raw)
            rhs.args[0] = assign("scaled", scale, "scaled", raw)
            push(name + " = " + ast.unparse(rhs), "active", name, raw)
            continue
        if name in ("d", "s", "D", "M", "N", "e"):
            aliases.append(ast.unparse(stmt))
            continue
        kind = {"S": "setup", "k": "ratio", "a": "dL", "t": "ticks", "b": "baseline",
                "y": "detrend", "q": "shape", "w": "offset", "z": "dy",
                "h": "delta", "u": "global", "v": "outer", "f": "fft"}[name]
        if isinstance(stmt, ast.AugAssign):
            kind = "zero" if isinstance(stmt.op, ast.Sub) else "unit"
        push("; ".join(aliases + [ast.unparse(stmt)]), kind, name, raw)
        aliases = []

    out = "\n".join(lines) + "\n"

    class Inline(ast.NodeTransformer):
        def visit_Name(self, node):
            if isinstance(node.ctx, ast.Load) and node.id in temps:
                return self.visit(copy.deepcopy(temps[node.id]))
            return node

    folded = ast.parse(out)
    folded.body = [s for s in folded.body if not (
        isinstance(s, ast.Assign) and isinstance(s.targets[0], ast.Name) and s.targets[0].id in temps)]
    assert ast.dump(Inline().visit(folded)) == ast.dump(tree)
    assert [s["pos"] for s in sites] == list(range(2, len(lines)+1))
    return out, sites
