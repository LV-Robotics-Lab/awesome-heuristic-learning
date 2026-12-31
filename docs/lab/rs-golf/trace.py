"""Run the pinned one-line Python. Pause *after* a selected expression.

Send the result object back into the generator unchanged. The copy converted to
a list for the reader never flows back into play. Preserve NumPy bool indices,
eager evaluation of both tuple members and the original walrus assignments.
"""
import ast
import json
import numpy as np

# Subexpressions must match one and only one node in each checked source.
TARGETS = {
    'rs-Lift': [
        ('approach', 'o[16:18]'), ('finger', 'o[7]'),
    ],
    'rs-PickPlaceCan': [
        ('can', 'o[16:18]'), ('drop', '(.15,.35)'),
        ('high', 'o[18]>.96'), ('aim', '(o[16:18],(.15,.35))[o[18]>.96]'),
        ('lift', '2.5-70*o[7]'), ('cap', '9-9*o[18]'),
        ('relative', 'o[11]'), ('release', 'o[17]>.32'),
    ],
    'rs-Stack': [
        ('approach', 'o[26:28]'), ('distance', 'e:=o[23:25]'),
        ('high', 'o[11]>.88'), ('finger', 'o[7]'),
        ('across', 'e[1]**2>e[0]**2'), ('yaw', '(e[1]**2>e[0]**2)*3.5-o[4]*5'),
        ('release', 'e@e<1e-4'),
    ],
    'rs-NutAssemblySquare': [
        ('nut', 'N:=o[16:18]'), ('cos', 'c:=.06-.12*(z:=o[21])*z'),
        ('sin', 's:=.12*z*o[22]'),
        ('approach', '(N:=o[16:18])+(c:=.06-.12*(z:=o[21])*z,s:=.12*z*o[22])-o[:2]'),
        ('distance', 'P:=(.23,.1)-N'), ('high', 'h:=(Z:=o[18])>.97'),
        ('narrow', 'o[7]-o[8]<.033'), ('delta', 'd:=Z-o[2]'),
        ('lift', '(o[7]-o[8]<.033)+4*(d:=Z-o[2])-.03'), ('cap', '9-9*Z'),
        ('levelX', '9*o[3:5]@(o[6],-o[5])'), ('levelY', '9*o[3:5]@o[5:7]'),
        ('align', '3*((o[12]-1j*o[13])**4).imag'), ('turn', '1667*s*c'),
        ('yaw', '(3*((o[12]-1j*o[13])**4).imag,1667*s*c)[h]'),
        ('release', 'P@P<9e-6'),
    ],
}


def traced_min(*values):
    calls.append('min')
    return min(*values)


def after_observation(value, lo, hi):
    # The exact NumPy subscript has returned. Use its result once and retain
    # the half-open index interval for the sensor sheet. The input remains
    # an ordinary ndarray. Both tuple operands run before selection.
    calls.append('ndarray.__getitem__')
    reads.append((lo, hi))
    return value


def prepare(text, task, compare=False):
    global policy, untouched
    assert np.__version__ == '1.26.4'
    tree = ast.parse(text)
    assert len(tree.body) == 1 and tree.body[0].targets[0].id == 'play'
    fn = tree.body[0].value
    assert isinstance(fn, ast.Lambda)
    out = fn.body
    assert isinstance(out, ast.List)
    targets = {out.elts[0].value: 'move', out.elts[1]: 'vertical', out.elts[-1]: 'grip'}
    for key, code in TARGETS[task]:
        matches = [node for node in ast.walk(out) if isinstance(node, ast.expr)
                   and ast.get_source_segment(text, node) == code]
        assert len(matches) == 1 and matches[0] not in targets, (task, code)
        targets[matches[0]] = key

    positions = {'action': [1, out.col_offset, out.end_col_offset]}

    class Stops(ast.NodeTransformer):
        def generic_visit(self, node):
            super().generic_visit(node)
            part = node
            if (isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name)
                    and node.value.id == 'o'):
                k = node.slice
                if isinstance(k, ast.Constant):
                    lo = k.value
                    hi = lo + 1
                else:
                    assert isinstance(k, ast.Slice) and k.step is None
                    lo = k.lower.value if k.lower else 0
                    hi = k.upper.value
                assert 0 <= lo < hi <= 32
                args = [node, ast.Constant(lo), ast.Constant(hi)]
                part = ast.copy_location(ast.Call(ast.Name('__after_o', ast.Load()), args, []), node)
            if node in targets:
                key = targets[node]
                assert node.lineno == node.end_lineno == 1 and key not in positions
                positions[key] = [1, node.col_offset, node.end_col_offset]
                pair = ast.Tuple([ast.Constant(key), part], ast.Load())
                return ast.copy_location(ast.Yield(pair), node)
            return part

    code = ast.fix_missing_locations(Stops().visit(tree))
    scope = {'min': traced_min, '__after_o': after_observation}
    exec(compile(code, task + '.py', 'exec'), scope)
    policy = scope['play']
    untouched = None
    if compare:
        reference = {}
        exec(compile(text, task + '.py', 'exec'), reference)
        untouched = reference['play']
    restart()
    return json.dumps(positions)


def restart():
    global live, previous, calls, reads, direct
    live = previous = direct = None
    calls, reads = [], []


def begin(values):
    global live, previous, direct
    if live is not None:
        raise RuntimeError('play is still running')
    obs = np.asarray(values.to_py(), dtype=np.float64)
    direct = untouched(obs.copy()) if untouched is not None else None
    live, previous = policy(obs), None


def advance():
    global live, previous
    calls.clear()
    reads.clear()
    try:
        key, previous = live.send(previous)
        value = np.asarray(previous).ravel().tolist()
    except StopIteration as end:
        live = previous = None
        if direct is not None and not np.array_equal(direct, end.value):
            raise RuntimeError('Trace changed the raw Python output')
        key, value = 'action', np.asarray(end.value, dtype=np.float64).tolist()
    return json.dumps([key, value, calls, reads], allow_nan=False, separators=(',', ':'))
