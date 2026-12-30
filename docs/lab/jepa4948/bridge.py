"""Provide the camera interface to the reviewed original eye.py and brain.py."""
import json
import sys
import types
from pathlib import Path
from types import SimpleNamespace as Bag

import cv2
import js
import numpy as np

cv2.setNumThreads(1)


class Camera:
    def __init__(self):
        self.lookat = np.zeros(3)


class Sensor:
    def __init__(self, model, height, width):
        if (height, width) != (840, 1280):
            raise ValueError('Camera dimensions')
        self.optics = model

    def update_scene(self, data, camera):
        self.c = camera

    def render(self):
        m = self.optics
        h = m.vis.headlight
        c = self.c
        if (m.vis.quality.offsamples or m.light_castshadow.any() or
            h.specular.any() or m.light_specular.any() or
            m.light_type[0] != 1 or tuple(m.light_dir[0]) != (0., 0., -1.)):
            raise ValueError('Unsupported camera configuration')
        path = stack(sys._getframe(), [])
        frame = js.jepa_camera(path, *c.lookat, float(c.distance), float(c.azimuth), float(c.elevation),
                               float(m.vis.global_.fovy), *h.ambient, float(h.diffuse[0]),
                               float(m.light_diffuse[0, 0]))
        return np.asarray(frame.to_py(), dtype=np.uint8).reshape(840, 1280, 3)


def optics():
    head = Bag(ambient=np.zeros(3), diffuse=np.zeros(3), specular=np.zeros(3))
    vis = Bag(quality=Bag(), headlight=head, global_=Bag())
    return Bag(vis=vis, light_castshadow=np.zeros(1), light_specular=np.zeros((1, 3)),
               light_type=np.zeros(1), light_dir=np.zeros((1, 3)), light_diffuse=np.zeros((1, 3)))


# eye.Camera only needs the renderer and free camera options. The real
# simulator runs in the same worker, outside the policy's Python namespace.
api = types.ModuleType('mujoco')
api.Renderer = Sensor
api.MjvCamera = Camera
sys.modules['mujoco'] = api


def install(name):
    module = types.ModuleType(name)
    module.__file__ = '/' + name + '.py'
    sys.modules[name] = module
    code = compile(Path(module.__file__).read_text(), module.__file__, 'exec')
    exec(code, vars(module))
    return module, code


brain, first = install('brain')
eye, second = install('eye')
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'dual arm RGB')
calls = {}
lines = []


def stack(frame, names):
    while frame and frame.f_code in calls:
        names.append(calls[frame.f_code])
        frame = frame.f_back
    return ' › '.join(reversed(names))


def report(frame, names):
    if path := stack(frame, names):
        js.jepa_enter(path)


def enter(code, offset):
    report(sys._getframe(1), [])


def visit(code, line):
    lines.append(-line if code.co_filename == '/eye.py' else line)


# OpenCV's built-ins have no module attribute. Match live function objects.
native = {id(getattr(cv2, name)): 'cv2.' + name for name in (
    'findContours', 'inRange', 'fitLine', 'solvePnP', 'Rodrigues', 'warpPerspective',
    'minAreaRect', 'findNonZero', 'cvtColor', 'dilate', 'countNonZero')}


def opencv(code, offset, target, arg):
    if name := native.get(id(target)):
        report(sys._getframe(1), [name])


def follow(code, prefix):
    for child in code.co_consts:
        if isinstance(child, types.CodeType):
            name = child.co_name
            if name.startswith('<'):
                name = name[1:-1] + '@' + str(child.co_firstlineno)
            calls[child] = prefix + name
            mask = monitor.events.PY_START | monitor.events.PY_RESUME | monitor.events.LINE
            if name in {'T', 'R', 'M', 'G'} or name.startswith('lambda'):
                mask |= monitor.events.CALL
            monitor.set_local_events(tool, child, mask)
            follow(child, prefix)


monitor.register_callback(tool, monitor.events.PY_START, enter)
monitor.register_callback(tool, monitor.events.PY_RESUME, enter)
monitor.register_callback(tool, monitor.events.LINE, visit)
monitor.register_callback(tool, monitor.events.CALL, opencv)
follow(first, 'brain.')
follow(second, 'eye.')
# Include the Python camera adapter when crossing into the live JS sensor.
# Its lines are outside the two displayed program files.
for method in (Sensor.update_scene, Sensor.render):
    calls[method.__code__] = method.__qualname__
    monitor.set_local_events(tool, method.__code__, monitor.events.PY_START)
cam = eye.Camera(optics())
image = None


def reset(seed):
    global policy, image
    cam.n = 0
    cam.reset(int(seed))
    policy = brain.Policy()
    image = None
    lines.clear()
    return json.dumps(policy.previous.tolist(), allow_nan=False)


def need():
    lines.clear()
    return json.dumps([policy.need(), lines])


def see(time):
    global image
    lines.clear()
    image = cam.view(Bag(time=time)).copy()
    return json.dumps([cam.n, lines])


def command():
    global image
    lines.clear()
    matrix = policy.command(image)
    image = None
    if matrix.shape != (5, 16) or not np.isfinite(matrix).all():
        raise ValueError('Expected five finite 16-axis actions')
    return json.dumps([matrix.tolist(), lines], separators=(',', ':'), allow_nan=False)
