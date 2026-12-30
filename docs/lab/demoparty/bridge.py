"""Adapt live images, encoders and contact arrays to the audited Python API."""
import json
import sys
import types
from pathlib import Path
from types import SimpleNamespace as Bag

import cv2
import js
import numpy as np

cv2.setNumThreads(1)


def install(name):
    module = types.ModuleType(name)
    module.__file__ = '/' + name + '.py'
    sys.modules[name] = module
    code = compile(Path(module.__file__).read_bytes(), module.__file__, 'exec')
    exec(code, vars(module))
    return module, code


policy, first = install('policy')
judge, second = install('judge')
monitor = sys.monitoring
tool = monitor.PROFILER_ID
monitor.use_tool_id(tool, 'YAM RGB')
calls = {}
lines = []


def report(frame, names):
    while frame and frame.f_code in calls:
        names.append(calls[frame.f_code])
        frame = frame.f_back
    if names:
        js.jepa_enter(' › '.join(reversed(names)))


def enter(code, offset):
    report(sys._getframe(1), [])


def visit(code, line):
    lines.append(-line if code.co_filename == '/judge.py' else line)


# Most cv2 extension functions have no module tag. Identify calls by object.
native = {id(getattr(cv2, name)): 'cv2.' + name for name in (
    'findContours', 'findNonZero', 'connectedComponentsWithStats', 'minAreaRect',
    'Rodrigues', 'boundingRect', 'minEnclosingCircle', 'convexHull', 'arcLength',
    'contourArea', 'approxPolyDP', 'split', 'min', 'max', 'subtract')}


def opencv(code, offset, target, arg):
    if name := native.get(id(target)):
        report(sys._getframe(1), [name])


def follow(code, prefix):
    for child in code.co_consts:
        if isinstance(child, types.CodeType):
            calls[child] = prefix + child.co_qualname.replace('.<locals>.', '.')
            mask = monitor.events.PY_START | monitor.events.PY_RESUME | monitor.events.LINE
            if prefix == 'policy.':
                mask |= monitor.events.CALL
            monitor.set_local_events(tool, child, mask)
            follow(child, prefix)


monitor.register_callback(tool, monitor.events.PY_START, enter)
monitor.register_callback(tool, monitor.events.PY_RESUME, enter)
monitor.register_callback(tool, monitor.events.LINE, visit)
monitor.register_callback(tool, monitor.events.CALL, opencv)
follow(first, 'policy.')
follow(second, 'judge.')


def reset(task, layout, groups, info):
    global agent, evaluator, joints
    fields = json.loads(info)
    names, joints = fields['bodies'], fields['joints']
    model = Bag(body=lambda s: Bag(id=names.index(s)), nbody=len(names),
                geom_bodyid=np.array(fields['owners'], dtype=np.int32))
    agent = policy.Controller('intact_' + task)
    evaluator = judge.Judge(task, model)
    lines.clear()
    if layout == 'default':
        return 'null'
    rng = np.random.default_rng(int(layout))
    return json.dumps([rng.uniform(-.012, .012, 2).tolist() for _ in range(groups)])


def need(tick):
    lines.clear()
    return json.dumps([agent.wants_rgb(tick), lines])


def sensor(buf, dtype, shape):
    array = np.asarray(buf.to_py(), dtype=dtype).reshape(shape).copy()
    array.setflags(write=False)
    return array


def command(tick, readings, rgb=None):
    lines.clear()
    obs = Bag(joints=sensor(readings, np.float64, 14),
              rgb=None if rgb is None else sensor(rgb, np.uint8, (960, 1280, 3)))
    action = agent(obs, tick)
    if action.shape != (14,) or not np.isfinite(action).all():
        raise ValueError('Expected 14 finite motor targets')
    return json.dumps([action.tolist(), agent.phase, str(agent.target), int(agent.frames),
                       int(agent.retries), agent.reason, lines], allow_nan=False, separators=(',', ':'))


def inspect_state(pairs, pos, rot, q):
    lines.clear()
    values = np.asarray(q.to_py(), dtype=np.float64)
    data = Bag(contact=Bag(geom=np.asarray(pairs.to_py(), dtype=np.int32).reshape(-1, 2)),
               xpos=np.asarray(pos.to_py(), dtype=np.float64).reshape(-1, 3),
               xmat=np.asarray(rot.to_py(), dtype=np.float64).reshape(-1, 9),
               joint=lambda s: Bag(qpos=values[joints[s]:joints[s] + 1]))
    evaluator.update(data)
    return json.dumps([evaluator._carried.tolist(), bool(evaluator._operated),
                       int(evaluator._count), bool(evaluator.passed), lines], separators=(',', ':'))
