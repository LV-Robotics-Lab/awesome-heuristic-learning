"""Insert pauses into the verified 21-line Python listing, leaving the math intact."""
import ast
import builtins
import math

from js import g1_enter

# A yield follows a complete source line, including both assignments separated
# by a semicolon. Loop-body yields occur twice. Never re-run an expression
# just to populate a value on screen.
after = {
    3: "'Y, W, v = 0'",
    4: "f'X {f.X:.4f}   Z {f.Z:.4f}'",
    5: "f'X {f.X:.5f}'",
    6: "f'Y {f.Y:.4f}   W {f.W:.4f}'",
    7: "f'Z {f.Z:.4f} rad'",
    8: "f'v {f.v:.4f}'",
    9: "f'B {B:.5f}'",
    10: "f'{x:.4f}   {y:.4f}   {w:.4f}'",
    11: "f'u {u:.3f} rad   v {v:.3f}'",
    12: "f'i {i:+d}'",
    13: "f'c {c:.3f}   s {s:.3f}   m {m:.3f}'",
    14: "f'k {k:.4f} rad'",
    15: "f'h {h:.4f} rad'",
    16: "f'l {l:.4f} rad'",
    17: "f'j {j:.4f} rad'",
    18: "f'q {q:.4f} rad'",
    19: "f'{len(o)}/12   ankle {o[-1]:.4f} rad'",
    20: "f'd {d:.4f} rad'",
}


def stop(line, value):
    return ast.parse(f"yield '{line} ' + ({value})").body[0]


def instrument(raw):
    tree = ast.parse(raw, 'policy.py')
    func = tree.body[1]
    assert func.name == 'f' and len(raw.splitlines()) == 21

    def visit(body):
        out = []
        for n, stmt in enumerate(body):
            num = stmt.lineno
            out.append(stmt)
            if isinstance(stmt, ast.If):
                stmt.body.append(stop(num, after[num]))
                stmt.orelse = [stop(num, "'False'")]
            elif isinstance(stmt, ast.For):
                stmt.body = [stop(num, after[num])] + visit(stmt.body)
            elif isinstance(stmt, ast.Return):
                assert num == 21
            elif n == len(body) - 1 or body[n+1].lineno != num:
                out.append(stop(num, after[num]))
        return out

    func.body = visit(func.body)
    scope = {}
    exec(compile(ast.fix_missing_locations(tree), 'policy.py', 'exec'), scope)
    # Only intercept functions actually called by the original expression.
    def trace(fn):
        def call(*args):
            g1_enter(fn.__name__)
            return fn(*args)
        return call
    for fn in (builtins.min, builtins.max, builtins.abs, math.sin, math.cos):
        scope[fn.__name__] = trace(fn)
    return scope['f']


with open('/policy.py', encoding='utf-8') as file:
    program = instrument(file.read())


def initial():
    it = program(*([0.] * 10))
    try:
        while True:
            next(it)
    except StopIteration as done:
        return done.value
