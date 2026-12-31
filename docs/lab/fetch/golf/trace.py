"""Suspend the pinned play() at evaluated expressions. Resume with the same object."""
import ast
import json
import numpy as np


def observed(key, expr, index=None):
    spans[key] = [expr.lineno, expr.col_offset, expr.end_col_offset]
    values = [ast.Constant(key), expr]
    if index is not None:
        values.append(index)
    return ast.copy_location(ast.Yield(ast.Tuple(values, ast.Load())), expr)


class Calls(ast.NodeTransformer):
    def visit_Call(self, node):
        self.generic_visit(node)
        # The reviewed files call abs, range and ndarray.clip. No call is inferred
        # when a guard short-circuits.
        node.args.insert(0, node.func)
        node.func = ast.Name('_invoke', ast.Load())
        return node


def _invoke(fn, *args, **kwargs):
    entries.append(getattr(fn, '__qualname__', fn.__name__))
    return fn(*args, **kwargs)


def instrument(tree, task):
    fn = tree.body[-1]
    if isinstance(fn, ast.Assign):
        assert fn.targets[0].id == 'play' and isinstance(fn.value, ast.Lambda)
        fun = fn.value
        fn = ast.parse('def play(o): pass').body[0]
        fn.args = fun.args
        fn.body = [ast.Return(fun.body)]
        tree.body[-1] = fn
    assert fn.name == 'play'
    out = []
    for node in fn.body[:-1]:
        out.append(node)
        if isinstance(node, ast.Global):
            continue
        name = node.target.id if isinstance(node, ast.AugAssign) else node.targets[0].id
        out.append(ast.Expr(observed(name, ast.copy_location(ast.Name(name, ast.Load()), node))))
    ret = fn.body[-1]
    assert isinstance(ret, ast.Return)
    expr = ret.value
    spans["action"] = [expr.lineno, expr.col_offset, expr.end_col_offset]
    if task.startswith('reach'):
        diff = expr if task == 'reach' else expr.left
        diff.left = observed('want', diff.left)
        if task != 'reach25':
            diff.right = observed('now', diff.right)
        if task != 'reach':
            expr.left = observed('diff', diff)
    elif task == 'pick':
        # [*(o[(o[15]<.03)*3:][:3]-o[6:9])*(9,9,4), 1/o[14]+60]
        movement = expr.elts[0].value
        destination = movement.left.left
        destination.value.slice.lower = observed('which', destination.value.slice.lower)
        movement.left.left = observed('aim', destination)
        expr.elts[0].value = observed('motion', movement)
        expr.elts[1] = observed('close', expr.elts[1])
    elif task == 'hand':
        # A yield inside a list comprehension would be invalid Python. Expand
        # this exact single, unfiltered comprehension into its equivalent loop.
        assert isinstance(expr, ast.IfExp)
        comp = expr.orelse
        assert len(comp.generators) == 1 and not comp.generators[0].ifs
        loop = comp.generators[0]
        branch = ast.parse('if True:\n return 0\nout = []\nfor i in []:\n out.append(i)\nreturn out').body
        branch[0].test = observed('settle', expr.test)
        branch[0].body[0].value = observed('hold', expr.body)
        branch[2].target, branch[2].iter = loop.target, loop.iter
        branch[2].body[0].value.args[0] = observed('joint', comp.elt, ast.Name('i', ast.Load()))
        fn.body = out + branch
        return
    elif task == 'slide':
        expr.elts[0].value = observed('planar', expr.elts[0].value)
        expr.elts[1] = observed('depth', expr.elts[1])
    elif task == 'push':
        movement = expr.elts[0].value
        line = movement.left.left.right
        line.right = observed('aligned', line.right)
    else:
        raise ValueError(task)
    out.append(ret)
    fn.body = out


def prepare(text, task, compare):
    global tested, reference, spans
    spans = {}
    reference = None
    if compare:
        scope = {}
        exec(compile(text, 'policy.py', 'exec'), scope)
        reference = scope['play']
    tree = Calls().visit(ast.parse(text))
    instrument(tree, task)
    scope = {'_invoke': _invoke}
    exec(compile(ast.fix_missing_locations(tree), 'golf.py', 'exec'), scope)
    tested = scope['play']
    restart()
    return json.dumps(spans)


def restart():
    global current, response, entries
    current = response = None
    entries = []
    for fn in (tested, reference):
        if fn is not None and 't' in fn.__globals__:
            fn.__globals__['t'] = 0


def begin(values):
    global current, response, expected
    if current is not None:
        raise RuntimeError('Suspended controller')
    o = np.asarray(values.to_py(), dtype=np.float64)
    expected = reference(o.copy()) if reference is not None else None
    current = tested(o)
    response = None


def advance():
    global current, response
    entries.clear()
    name = current.gi_code.co_name
    try:
        key, response, *index = current.send(response)
        if isinstance(response, bytes):
            data = response.decode('ascii')
        elif isinstance(response, complex):
            data = [response.real, response.imag]
        else:
            data = np.asarray(response).ravel().tolist()
    except StopIteration as done:
        current = response = None
        if expected is not None and not np.array_equal(done.value, expected):
            raise RuntimeError('Tracing changed a control value')
        key, index, data = 'action', [], np.asarray(done.value).ravel().tolist()
    return json.dumps((key, data, index, name, entries), allow_nan=False, separators=(',', ':'))
