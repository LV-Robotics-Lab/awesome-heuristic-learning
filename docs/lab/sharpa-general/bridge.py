"""Run the pinned policy. Expose selected expressions immediately after execution."""
import ast
import json
import numpy as np

_sg_events = []
_sg_stack = []


def _sg_call(name, function, *args, **kw):
    _sg_stack.append(name)
    _sg_events.append(' › '.join(_sg_stack))
    try:
        return function(*args, **kw)
    finally:
        _sg_stack.pop()


class SGCalls(ast.NodeTransformer):
    def visit_Call(self, node):
        name = ast.unparse(node.func)
        if name.startswith('_sg_'):
            return node
        self.generic_visit(node)
        return ast.copy_location(ast.Call(ast.Name('_sg_call', ast.Load()),
                                 [ast.Constant(name), node.func, *node.args], node.keywords), node)


def _sg_read(line, value):
    row = [line, np.asarray(value).tolist(), _sg_events.copy()]
    _sg_events.clear()
    return json.dumps(row, allow_nan=False)


def _sg_compile(source):
    # Inserting a generator pause never evaluates the original RHS twice.
    probes = {20:'len(p)', 21:'p[0]', 22:'center', 25:'widths.min()', 26:'j', 27:'yaw', 28:'w',
              33:'self.rot', 37:'self.target', 42:'self.grip', 44:'self.approach', 45:'self.lift',
              50:'t', 51:'s', 53:'c', 54:'xyz', 57:'vel', 59:'omega', 60:'fingers', 64:'j', 66:'fingers[j]'}
    parsed = ast.parse(source)
    seen = set()
    edits = {}
    for n in ast.walk(parsed):
        if not isinstance(n, (ast.Assign, ast.AugAssign)):
            continue
        line = n.lineno
        if line in probes:
            edits[n.end_lineno] = ' '*n.col_offset + f'yield _sg_read({line},{probes[line]})'
            seen.add(line)
    assert seen == set(probes)
    lines = []
    for i,s in enumerate(source.splitlines(),1):
        if i == 49:
            assert s.strip() == 'self.setup(o)'
            lines += ['            _sg_stack.append("Policy.setup")',
                      '            _sg_events.append("Policy.setup")',
                      '            yield from self.setup(o)', '            _sg_stack.pop()']
        elif i == 67:
            assert s.strip().startswith('return np.concatenate')
            lines += ['        u = '+s.strip()[7:], '        yield _sg_read(67,u)', '        return u']
        else:
            lines.append(s)
        if i in edits:
            lines.append(edits[i])
    tree = SGCalls().visit(ast.parse('\n'.join(lines)))
    ns=dict(_sg_call=_sg_call,_sg_read=_sg_read,_sg_events=_sg_events,_sg_stack=_sg_stack)
    exec(compile(ast.fix_missing_locations(tree),'policy.py','exec'),ns)
    return ns['Policy']


_SGPolicy = _sg_compile(_source)

def _sg_init(body, parts, cloud):
    global _initial
    vertices = np.asarray(cloud.to_py()).copy().reshape(-1,3)
    shapes=[]
    j=0
    for i,n in json.loads(parts):
        shapes.append((i,vertices[j:j+n],None))
        j+=n
    assert j==len(vertices)
    _initial = dict(object_body=body, collision_meshes=shapes)


def _sg_reset():
    global _p, _sg_it
    _sg_it=None
    _sg_stack.clear()
    _sg_events.clear()
    _p=_SGPolicy()


def _sg_begin(time, ref, q, pos, quat, com):
    global _sg_it
    obs=dict(time=time, wrist_pose=np.asarray(ref.to_py()).copy(), qpos=np.asarray(q.to_py()).copy())
    if not hasattr(_p,'start'):
        b=_initial['object_body']
        obs.update(_initial, xpos={b:np.asarray(pos.to_py()).copy()}, xquat={b:np.asarray(quat.to_py()).copy()}, xipos={b:np.asarray(com.to_py()).copy()})
    _sg_it=_p.act(obs)


def _sg_next():
    try:
        return next(_sg_it)
    except StopIteration as end:
        return json.dumps([0,end.value.tolist(),[]],allow_nan=False)
