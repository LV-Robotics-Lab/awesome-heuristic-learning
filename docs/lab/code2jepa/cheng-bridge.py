"""Cooperate with the UI at each external callback in Cheng's play().

The only AST change is C(...) -> (yield C(...)), etc. The callback yields a
request. Its eventual return value (a Cloud or None) flows back through send().
All arithmetic, branching, loop bounds and sklearn calls remain Python.
"""
import ast
import importlib.util
import json
import sys
import types

import js
import numpy as np

spec = importlib.util.spec_from_file_location('helpers', '/contact/cheng_helpers.py')
helpers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helpers)
api = ('C', 'm', 'Z', 'G', 'A')


class Pause(ast.NodeTransformer):
    def visit_Call(self, node):
        self.generic_visit(node)
        if isinstance(node.func, ast.Name) and node.func.id in api:
            return ast.copy_location(ast.Yield(node), node)
        return node


with open('/contact/play.py', encoding='utf-8') as f:
    tree = ast.parse(f.read(), 'play.py')
public = dict(__name__='cheng')
exec(compile(ast.fix_missing_locations(Pause().visit(tree)), 'play.py', 'exec'), public)
play = public['play']
locations = list(play.__code__.co_positions())


def callback(name):
    def emit(*args, **opts):
        return name, args, opts
    return emit


callbacks = tuple(callback(n) for n in api)
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'Cheng contact')
frames = {}
visits = []


def report(frame, stack):
    while frame is not None and frame.f_code in frames:
        name = frames[frame.f_code]
        stack.append(name or frame.f_locals['name'])
        frame = frame.f_back
    if stack:
        js.contact_enter(' › '.join(reversed(stack)))


def enter(code, offset):
    report(sys._getframe(1), [])


def call(code, offset, target, arg0):
    # CALL reports the actual object, including sklearn's validation wrapper.
    if target is public['dbscan']:
        report(sys._getframe(1), ['sklearn.cluster.dbscan'])


def visit(code, line):
    visits.append(line)


def trace(code, label, policy=False):
    frames[code] = label
    mask = monitor.events.PY_START | monitor.events.PY_RESUME
    if policy:
        mask |= monitor.events.LINE | monitor.events.CALL
        for sub in code.co_consts:
            if isinstance(sub, types.CodeType):
                trace(sub, sub.co_name, True)
    monitor.set_local_events(tool, code, mask)


monitor.register_callback(tool, monitor.events.PY_START, enter)
monitor.register_callback(tool, monitor.events.PY_RESUME, enter)
monitor.register_callback(tool, monitor.events.CALL, call)
monitor.register_callback(tool, monitor.events.LINE, visit)
trace(play.__code__, 'play', True)
trace(callbacks[0].__code__, '')
for cls in (helpers.Cloud, helpers.Motion):
    for f in vars(cls).values():
        if isinstance(f, property):
            f = f.fget
        if isinstance(f, types.FunctionType):
            trace(f.__code__, f.__qualname__)
trace(helpers.scan.__code__, 'scan')


def encode(data):
    return json.dumps(data, allow_nan=False, separators=(',', ':'))


def begin(scene):
    global running, motion, answer, request, segment
    env = json.loads(scene)
    motion = helpers.Motion(env)
    running = play(*callbacks, env['n'], env['p'])
    segment = request = answer = None


def resume():
    global answer, request
    visits.clear()
    try:
        request = running.send(answer)
    except StopIteration:
        request = None
        return encode(dict(name='return', lines=visits))
    answer = None
    name, args, options = request
    line, last, start, end = locations[running.gi_frame.f_lasti//2]
    assert line == last and start is not None and end is not None
    return encode(dict(name=name, args=helpers.packet(args), options=options,
                       lines=visits, line=line, start=start, end=end))


def preview(cloud):
    # Max height per 2 mm square for a compact display only. The policy uses
    # every 1 mm point of the full Cloud, in its original order.
    x = ((cloud.p.real+340)/2).astype(int)
    y = ((220-cloud.p.imag)/2).astype(int)
    image = np.zeros((220, 340), dtype=np.uint8)
    data = np.where(cloud.col == 28, 255, np.clip(cloud.h, 1, 254))
    np.maximum.at(image, (y, x), data)
    a = image.ravel()
    cuts = np.r_[0, np.flatnonzero(a[1:] != a[:-1])+1, a.size]
    lo = cuts[:-1]
    return np.stack((lo, np.diff(cuts), a[lo]), axis=1)[a[lo] != 0].ravel().tolist()


def observe(raw):
    global answer
    assert request[0] == 'C'
    answer = helpers.scan(json.loads(raw))
    return encode(dict(points=len(answer.p), mode=answer.mode(4, 80), image=preview(answer)))


def plan():
    global segment
    segment = motion.plan(*request)
    return encode(segment)


def sample(frame):
    return encode(motion.sample(segment, frame))
