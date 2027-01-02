"""Capture evaluations in the two pinned detectors. Run once in a dedicated worker."""
import ast
import json
import numpy as np


def tap(name, fn, *args):
    path = stack[-1] + " › " + name
    if calls and calls[-1][0] == path:
        calls[-1][1] += 1
    else:
        calls.append([path, 1])
    stack.append(path)
    try:
        return fn(*args)
    finally:
        stack.pop()


def score_term(value, sign=1):
    terms.append(float(value) * sign)
    return value


def stop(line, *data):
    events.append([line, data, list(calls)])
    calls.clear()


def margin(line, score):
    stop(line, float(score))
    return score


# Read only values in the running frame. A's inner loop stops after each
# completed resonator. All 18 visits, including the loop index, are retained.
observations = [
    {3: "len(x), max(map(abs, x))", 4: "len(y), max(map(abs, y))",
     5: "len(v)", 7: "i, z.real, z.imag", 8: "i, abs(t)", 9: "i, v[-1]",
     10: "m", 11: "", 12: "", 13: "len(d), max(map(abs, d))", 14: "h, p",
     15: "len(s)", 16: "len(t), len(a)", 17: ""},
    {4: "len(x), x.max()", 5: "len(y), y.mean()", 6: "len(j), j.max()",
     7: "*r[:4]", 8: "len(s)", 9: "*a.shape", 10: "p[-1], m[-1], h[-1], g[-1]",
     11: "*v.shape"},
]


def call(helper, *args):
    return ast.Call(ast.Name(helper, ast.Load()), list(args), [])


def collect(expr):
    # Keep the original binary tree, argument order and arithmetic unchanged.
    if isinstance(expr, ast.BinOp) and isinstance(expr.op, (ast.Add, ast.Sub)):
        expr.left = collect(expr.left)
        expr.right = call('_term', expr.right, ast.Constant(-1 if isinstance(expr.op, ast.Sub) else 1))
        return expr
    return call('_term', expr)


class Probes(ast.NodeTransformer):
    def __init__(self, side):
        self.observe = observations[side]
        self.side = side

    def visit_Call(self, node):
        # Instrument only call sites in the two short sources. Do not count
        # NumPy internals, implicit operators or probe formatting functions.
        name = ast.unparse(node.func)
        if name.startswith('x[') or name.startswith('a[') or name.endswith('.mean'):
            name = name.rsplit('.', 1)[-1]
        self.generic_visit(node)
        assert not node.keywords
        return ast.copy_location(call('_tap', ast.Constant(name), node.func, *node.args), node)

    def visit_Return(self, node):
        self.generic_visit(node)
        node.value = call('_margin', ast.Constant(node.lineno), collect(node.value))
        return node

    def generic_visit(self, node):
        node = super().generic_visit(node)
        if not self.side and isinstance(node, ast.For) and node.lineno == 6:
            node.body.insert(0, ast.parse('_stop(6, i)').body[0])
        if not self.side and isinstance(node, ast.Assign) and node.lineno == 8:
            # One record after processing all 96 samples at this frequency.
            return node
        if isinstance(node, (ast.Assign, ast.AugAssign, ast.For)) and node.lineno in self.observe:
            snippet = f'_stop({node.lineno}, {self.observe[node.lineno]})'
            return [node, ast.copy_location(ast.parse(snippet).body[0], node)]
        return node


def detector(path, side):
    program = ast.parse(open(path).read(), path)
    fn = next(n for n in program.body if isinstance(n, ast.FunctionDef))
    Probes(side).visit(fn)
    env = dict(_tap=tap, _term=score_term, _margin=margin, _stop=stop)
    exec(compile(ast.fix_missing_locations(program), path, 'exec'), env)
    return env['vad']


models = [detector('vad_a.py', 0), detector('vad_b.py', 1)]
calls, events, terms, stack = [], [], [], []


def reset_stream():
    global states
    states = [[], []]


def pair(pcm):
    assert len(pcm) == 960
    output = []
    for side, (fn, state) in enumerate(zip(models, states)):
        events.clear()
        terms.clear()
        calls.clear()
        stack[:] = ['vad_b.vad' if side else 'vad_a.vad']
        score = fn(pcm, state)
        # The bars use exactly the bands in the original state vectors.
        bands = state[-1][4:26].tolist() if side else [v[1] for n, v, _ in events if n == 9]
        output.append(dict(score=float(score), events=list(events), terms=list(terms), bands=bands))
    return output


def analyze(pcm):
    data = bytes(pcm.to_py()) if hasattr(pcm, 'to_py') else bytes(pcm)
    assert len(data) % 960 == 0
    frames = [pair(data[j:j+960]) for j in range(0, len(data), 960)]
    return json.dumps(frames, separators=(',', ':'), allow_nan=False)

