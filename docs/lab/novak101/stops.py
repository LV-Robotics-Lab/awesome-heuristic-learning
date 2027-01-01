"""Checkpoints on the unedited code. Never substitute computed commands."""
import gc
from hashlib import sha256
import importlib.util
import inspect
import json
import os
from pathlib import Path
import sys
from types import CodeType

import js
import numpy as np
import cv2
from pyodide.ffi import run_sync
import novak_host as host

ROOT = '/novak/'
sys.path.insert(0, ROOT)
os.chdir(ROOT)
import mujoco


def load(tag, name):
    spec = importlib.util.spec_from_file_location(name, ROOT+tag+'/'+name+'.py')
    item = importlib.util.module_from_spec(spec)
    sys.modules[name] = item
    spec.loader.exec_module(item)
    return item


control = load('v2', 'control')
policies, environments = {}, {}
for version in ('v2', 'v1'):
    desk = load(version, 'desk_sim')
    desk.OUT_DIR = Path('.')
    desk.SOURCE = Path('model')
    policies[version] = load(version, 'policy')
    environments[version] = load(version, 'sim_env')

M = sys.monitoring
START, END, LINE = M.events.PY_START, M.events.PY_RETURN, M.events.LINE


def path(frame):
    names = []
    while frame is not None:
        c = frame.f_code
        if c.co_filename.startswith(ROOT):
            names.append(c.co_qualname.replace('.<locals>.', '.'))
        frame = frame.f_back
    return ' › '.join(names[::-1])


def packet(obj):
    return json.dumps(obj, default=lambda x: x.tolist(), allow_nan=False, separators=(',', ':'))


class Cancelled(BaseException):
    pass


class Trace:
    def __init__(self, env, current, live):
        self.env, self.current, self.live = env, current, live
        self.id = next(i for i in range(5, -1, -1) if M.get_tool(i) is None)
        self.tick, self.seq, self.split = 0, 0, False
        self.final, self.paths, self.codes = None, {}, {}
        self.episode = env.episode.__code__
        self.move = control.Motion.move.__code__
        self.plan = env.policy.plan.__code__
        self.locate = env.policy.locate.__code__

    def install(self):
        def add(code, extra=0):
            self.codes[code] = START | extra
            for child in code.co_consts:
                if isinstance(child, CodeType) and child.co_name in ('box', 'width', 'add_cam'):
                    add(child, LINE if child.co_name == 'box' else END)
        for mod in (self.env, self.env.policy, self.env.desk, control):
            for fn in vars(mod).values():
                if inspect.isfunction(fn) and fn.__module__ == mod.__name__:
                    add(fn.__code__)
        for fn in (control.Motion.__init__, control.Motion.hold, mujoco.mj_setConst,
                   mujoco.MjModel.from_xml_string, mujoco.MjData.__init__,
                   mujoco.Renderer.update_scene, mujoco.Renderer.render, mujoco.mj_step):
            add(fn.__code__)
        add(self.move, LINE)
        add(self.locate, LINE)
        add(self.plan, LINE)
        add(self.episode, LINE | END)
        M.use_tool_id(self.id, 'SO-101 visual grasp')
        for kind, fn in ((START, self.enter), (END, self.leave), (LINE, self.line)):
            M.register_callback(self.id, kind, fn)
        for code, mask in self.codes.items():
            M.set_local_events(self.id, code, mask)

    def remove(self):
        for code in self.codes:
            M.set_local_events(self.id, code, 0)
        for kind in (START, END, LINE):
            M.register_callback(self.id, kind, None)
        M.free_tool_id(self.id)

    def stop(self, f, pos, kind, **data):
        # Each source number is the line just evaluated. LINE fires before
        # the next statement, so the locals here already contain the result.
        item = dict(kind=kind, idx=self.seq, pos=pos, file=f.f_code.co_filename[len(ROOT):],
                    owner=path(f), calls=[dict(path=p, n=n) for p, n in self.paths.items()],
                    tick=self.tick, cycle=str(self.tick + (kind == 'command')), **data)
        self.paths.clear()
        self.seq += 1
        if kind == 'done':
            self.final = packet(dict(item, last=True))
        elif self.live:
            if not run_sync(js.novakGate(packet(item))):
                raise Cancelled()
        else:
            js.novakCollect(packet(item))

    def enter(self, code, offset):
        f = sys._getframe(1)
        route = path(f)
        self.paths[route] = self.paths.get(route, 0)+1
        if code is self.move:
            self.split = False
        if code is self.locate:
            self.flipping = self.closed = False

    def leave(self, code, offset, result):
        f = sys._getframe(1)
        if code.co_name == 'width':
            self.stop(f, 54, 'width', direction=f.f_locals['sign'], width=result)
        elif code is self.episode:
            self.stop(f, 109, 'done', result=result)

    def line(self, code, pos):
        f = sys._getframe(1)
        if code is self.episode:
            if pos not in (44, 51, 53, 73, 74, 75, 79, 85, 88, 95, 107):
                return
            a = f.f_locals
            if pos == 44:
                if self.seq == 0:
                    self.stop(f, 43, 'setup', mass=a['mass'], friction=a['friction'], ulp=a['d'].ulp)
            elif pos == 51:
                self.stop(f, 50, 'images', std=a['images'][0].std(), roi=a['c']['roi'],
                          digests=[sha256(im).hexdigest() for im in a['images']],
                          rgb=sha256(np.stack(a['images'])).hexdigest())
            elif pos == 53:
                self.stop(f, 52, 'estimate', estimate=a['out']['estimate'])
            elif pos == 73:
                self.stop(f, 72, 'command', stage=a['stage'], command=a['q'], speed=a['speed'])
            elif pos == 74:
                self.tick += 1
                self.stop(f, 73, 'step', stage=a['stage'])
            elif pos == 75:
                self.stop(f, 74, 'peak', peak=a['peak'], stage=a['stage'], cycleEnd=True)
            elif pos == 85:
                self.stop(f, 79, 'touch', offset=a['rel'], touch=a['touch'])
            elif pos == 88:
                self.stop(f, 87, 'margin', margin=a['margin'], extent=a['extent'])
            elif pos == 95 and not getattr(self, 'judged', False):
                self.judged = True
                self.stop(f, 88, 'judge', upright=a['rotation'][2, 2],
                          velocity=np.linalg.norm(a['d'].qvel[6:]), passed=bool(a['ok']))
        elif code is self.locate:
            if pos in ((27, 28, 30) if self.current else (15,)):
                if pos == 30:
                    if self.closed:
                        return
                    self.closed = True
                a = f.f_locals
                mask = a['mask']
                if not self.current:
                    x, y, r, b = a['c']['roi']
                    mask = mask[y:b, x:r]
                host.sendMask(np.ascontiguousarray(mask))
                line = {27: 26, 28: 27, 30: 29, 15: 14}[pos]
                self.stop(f, line, 'mask', count=np.count_nonzero(mask),
                          phase={27: 'threshold', 28: 'open', 30: 'close', 15: 'global'}[pos])
            elif pos == 57:
                self.flipping = True
            elif pos == 58 and self.flipping:
                self.flipping = False
                self.stop(f, 57, 'flip', yaw=np.rad2deg(f.f_locals['yaw']))
        elif code.co_name == 'box' and pos == (41 if self.current else 27):
            a = f.f_locals
            self.stop(f, pos-1, 'box', target=a['key'], center=a['center'],
                      shape=[a['w'], a['h']], angle=a['angle'],
                      contour=a['contour'].reshape(-1, 2))
        elif code is self.plan:
            if pos == (70 if self.current else 40):
                self.stop(f, 68 if self.current else 39, 'pick', pick=f.f_locals['pick'])
            if pos == (72 if self.current else 41):
                self.stop(f, 70 if self.current else 40, 'place',
                          place=f.f_locals['place' if self.current else 'pad'])
            if self.current and pos == 98 and not getattr(self, 'checked', False):
                self.checked = True
                self.stop(f, 96, 'path', length=len(f.f_locals['poses']))
        elif code is self.move and pos == 67:
            a = f.f_locals
            if a['i'] == 1 or a['count'] > 1 and not self.split:
                self.split |= a['count'] > 1
                self.stop(f, 64, 'split', stage=a['stage'], count=a['count'], i=a['i'],
                          xyz=a['p'][:3], q=a['q'], end=a['end'][:3])


def run(geometry, program, seed, flip, scene, live):
    mujoco.settings = json.loads(scene)
    sim = environments[geometry]
    sim.policy = policies[program]
    angle = sim.desk.PART_YAW_DEG
    if flip:
        sim.desk.PART_YAW_DEG += 180
    trace = Trace(sim, program == 'v2', live)
    trace.install()
    try:
        sim.episode(seed)
        return trace.final
    except Cancelled:
        return None
    finally:
        trace.remove()
        sim.desk.PART_YAW_DEG = angle
        gc.collect()
