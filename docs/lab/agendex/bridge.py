"""Python boundary for XHand.xArm7.Table.Vertical on three supports."""
import ast
import json
from pathlib import Path
import sys
import types

import js
import numpy as np
from pyodide.ffi import to_js

root = Path('/ag')
# The __init__ convenience API imports the off-line URDF reader. The runnable
# controller needs only these numerical modules from the same package.
package = types.ModuleType('cloud_grasp')
package.__path__ = [str(root / 'cloud_grasp')]
sys.modules['cloud_grasp'] = package
sys.path.insert(0, str(root))
from cloud_grasp import policy, arm
from cloud_grasp.pads import calibrate
from cloud_grasp.profiles import read, program
from criterion import consecutive

# Compile the original projection function alone. The rest of this module
# samples meshes off-line with trimesh. Use the source file's line numbers.
cloud_path = root / 'cloud_grasp/clouds.py'
tree = ast.parse(cloud_path.read_text())
tree.body = [n for n in tree.body if getattr(n, 'name', '') == 'world_object']
assert len(tree.body) == 1
exec(compile(tree, str(cloud_path), 'exec'))

def array(v):
    return None if v is None else np.asarray(v)

parts = json.loads((root / 'robot.json').read_text())
nodes = [(p, array(t), i, array(a), array(v)) for p, t, i, a, v in parts.pop('nodes')]
limits = array(parts.pop('hl'))
robot = {k: array(v) for k, v in parts.items()}
robot['cal'] = {'pads': calibrate(nodes, limits, read('a055.json'))}
dynamic = (root / 'live.py').is_file()

if dynamic:
    from dynamic_grasping.candidate4 import create
    from live import Live

    trace = Live(lambda root_name, path: js.grasp_enter(path))
else:
    env = np.fromfile(root / 'env.bin', '<f4').reshape(32768, 3)
    # Log real CPython function entries and source line visits in step(). Each
    # wrapper step stays synchronous. Never evaluate a branch a second time.
    mon = sys.monitoring
    tool = mon.PROFILER_ID
    mon.use_tool_id(tool, 'AgenDexGrasp live trace')
    step_code = policy.Controller.step.__code__
    hooks = {f.__code__ for obj in (policy.Controller, arm.Arm, policy)
             for f in vars(obj).values() if isinstance(f, types.FunctionType)}
    lines = []

    def enter(code, offset):
        frame = sys._getframe(1)
        stack = []
        while frame and frame.f_code in hooks:
            if frame.f_code is step_code:
                if stack:
                    js.grasp_enter(' › '.join(reversed(stack)))
                break
            stack.append(frame.f_code.co_qualname)
            frame = frame.f_back

    def visit(code, line):
        lines.append(line)

    mon.register_callback(tool, mon.events.PY_START, enter)
    mon.register_callback(tool, mon.events.LINE, visit)
    for fn in hooks:
        mon.set_local_events(tool, fn, mon.events.LINE if fn is step_code else mon.events.PY_START)

def reset(index):
    global control, local, points, env
    local = np.fromfile(root / f'local-{index}.bin', '<f4').reshape(8192, 3)
    if dynamic:
        env = np.fromfile(root / f'env-{index}.bin', '<f4').reshape(32768, 3)
        env.flags.writeable = False
        control = create('XHand', robot)
        trace.clear()
    else:
        control = policy.Controller(robot, program('shared', 'XHand.xArm7.Table.Vertical'))
        lines.clear()
    points = None

def project(rotation, pos):
    global points
    points = world_object(local, rotation.to_py(), pos.to_py())
    return float(points[0, 2])

def ready():
    trace.clear()
    return control.ready(points, env)

def evaluate(t, q):
    if dynamic:
        trace.clear()
    else:
        lines.clear()
    u = control.step(t, points, env, np.asarray(q.to_py()))
    return to_js(u)

def status(t=None):
    if dynamic:
        return json.dumps(trace.status(control, t))
    c = control
    return json.dumps(dict(lines=lines, gain=float(c.gain), initial_gain=float(c.initial_gain),
                           motion_mm=float(c.motion) * 1000, applied=c.applied.tolist(),
                           start=int(c.start), grip=int(c.grip), high=int(c.high),
                           feasible=bool(c.ok)))

def report():
    return json.dumps(control.report(), default=lambda v: v.item())

def current_cloud():
    return to_js(points.reshape(-1))
