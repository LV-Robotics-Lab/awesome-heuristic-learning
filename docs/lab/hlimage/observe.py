"""Read the executing frames without rewriting the Phase 2 source."""
import json
import linecache
import re
import sys

import cv2
import js
import numpy as np
from pyodide.ffi import run_sync

from hlinet.classifier.predict import predict

# Match the BGR -> HSV kernel in the native OpenCV reference. OpenCV
# handles all other conversions. This wrapper touches no model functions.
from hsv import hsv
from pyramid import down, up

opencv_color = cv2.cvtColor


def native_color(image, code, *args, **kwargs):
    if (code == cv2.COLOR_BGR2HSV and not args and not kwargs
            and image.dtype == np.uint8 and image.shape == (64, 64, 3)):
        return hsv(image)
    return opencv_color(image, code, *args, **kwargs)


opencv_down, opencv_up = cv2.pyrDown, cv2.pyrUp


def native_down(image, *args, **kwargs):
    if (not args and not kwargs and image.dtype == np.float32
            and image.shape in {(64, 64), (32, 32), (16, 16)}):
        return down(image)
    return opencv_down(image, *args, **kwargs)


def native_up(image, *args, **kwargs):
    if (not args and image.dtype == np.float32 and image.shape in {(32, 32), (16, 16), (8, 8)}
            and kwargs == {'dstsize': (2*image.shape[1], 2*image.shape[0])}):
        return up(image)
    return opencv_up(image, *args, **kwargs)


cv2.cvtColor = native_color
cv2.pyrDown = native_down
cv2.pyrUp = native_up

mon = sys.monitoring
tool = mon.PROFILER_ID
mon.use_tool_id(tool, 'HL-ImageNet trace')
cv2.setNumThreads(1)
trace = []
step = False
source = linecache.getlines(predict.__code__.co_filename)
stages = [predict.__globals__[name] for name in predict.__code__.co_names
          if '_verify' in name]
assert len(stages) == 8


def observe(code, line):
    # A LINE event occurs just before the statement. Within the eight
    # verification helpers, only stop on actual assignments to rank one.
    swap = code is not predict.__code__
    if swap and not source[line - 1].strip().startswith('candidates[0],'):
        return
    frame = sys._getframe(1).f_locals
    candidates = frame.get('candidates', [])
    if line <= 180:
        candidates = sorted(candidates, key=lambda x: x[1], reverse=True)
    top = [[name, float(score)] for name, score, _ in candidates[:5]]
    event = [line, top]
    if swap:
        # Values used by this branch, not the alternatives it skipped.
        distance = 3 if source[line-2].strip() == 'if idx == 1:' else 1
        test = source[line - distance - 1]
        stats = frame.get('s', {})
        values = {k: float(stats[k]) for k in re.findall(r's\.get\("(\w+)"', test)
                  if k in stats}
        for k in re.findall(r'\b\w+\b', test):
            if isinstance(frame.get(k), (int, float, np.number)):
                values[k] = float(frame[k])
        event.append(dict(test=line-distance, values=values))
    if not swap:
        event.append(None)
    event += [code.co_name, []]
    trace.append(event)
    if step:
        wait = js.on_line(json.dumps(event), json.dumps(trace[-2][4] if len(trace) >= 2 else []))
        if wait is not None:
            run_sync(wait)


# Log actual entries into the project functions that prepare the scene,
# score the leaves and run the checks. Only join contiguous Python frames.
# A helper call never implies that its conditional assignment ran.
def entered(code, offset):
    frame = sys._getframe(1)
    path = []
    while frame and frame.f_code in children:
        path.append(children[frame.f_code])
        frame = frame.f_back
    if trace and frame and frame.f_code is predict.__code__:
        trace[-1][4].append(' › '.join(['predict', *reversed(path)]))


mon.register_callback(tool, mon.events.LINE, observe)
mon.register_callback(tool, mon.events.PY_START, entered)
children = {fn.__code__: fn.__qualname__ for fn in predict.__globals__.values()
            if hasattr(fn, '__code__') and getattr(fn, '__module__', '').startswith('hlinet')
            and fn is not predict}
builder = type(predict.__globals__['_builder'])
children.update({fn.__code__: fn.__qualname__ for fn in vars(builder).values()
                 if hasattr(fn, '__code__')})


def run(pixels, interactive):
    global step
    image = np.frombuffer(pixels.to_py(), dtype=np.uint8)
    image = cv2.cvtColor(image.reshape(64, 64, 3), cv2.COLOR_RGB2BGR)
    step = interactive
    trace.clear()
    functions = [predict, *stages]
    for code in children:
        mon.set_local_events(tool, code, mon.events.PY_START)
    for func in functions:
        flags = mon.events.LINE | (mon.events.PY_START if func is not predict else 0)
        mon.set_local_events(tool, func.__code__, flags)
    try:
        result = predict(image, mode='full')
    finally:
        for code in children:
            mon.set_local_events(tool, code, 0)
        for func in functions:
            mon.set_local_events(tool, func.__code__, 0)
    before = next(top[0][0] for line, top, *_ in trace if line == 185)
    return json.dumps(dict(label=result.label, before=before, proof=result.proof, trace=trace))


json.dumps([cv2.__version__, np.__version__, sys.version.split()[0]])
