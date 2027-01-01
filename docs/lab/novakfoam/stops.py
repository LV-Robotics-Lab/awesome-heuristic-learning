"""Run the unedited simulation with optional stops on the executed path."""
import gc
import json
import sys
import inspect
from types import CodeType
from pathlib import Path

import js
from pyodide.ffi import run_sync

ROOT = '/novakfoam/'
sys.path.insert(0, ROOT)
import cv2
import numpy as np
import foam_host as host
import mujoco as mj
import control
import policy
import sim_world
import sim_env

def packet(o):
    return json.dumps(o, default=lambda x:x.tolist(), allow_nan=False, separators=(',',':'))

def simulate(scene):
    mj.settings = cfg = json.loads(scene)
    try:
        return packet(sim_env.run_episode(cfg['seed'], json.loads(Path(ROOT+'calib_sim.json').read_text())))
    finally:
        mj.body = None
        gc.collect()

M = sys.monitoring
START, END, LINE = M.events.PY_START, M.events.PY_RETURN, M.events.LINE


def path(frame):
    names = []
    while frame:
        c = frame.f_code
        if c.co_filename.startswith(ROOT):
            names.append(c.co_qualname.rsplit('.<locals>.', 1)[-1])
        frame = frame.f_back
    return ' › '.join(names[::-1])


class Cancelled(BaseException):
    pass


class Trace:
    def __init__(self, live):
        self.id = next(i for i in range(5, -1, -1) if M.get_tool(i) is None)
        self.live = live
        self.seq = self.move = self.frame = 0
        self.starting_stage = False
        self.calls, self.codes = {}, {}
        self.final = None
        self.detect = policy.detect_letters.__code__
        self.match = policy._match_orientation.__code__
        self.run = sim_env.run_episode.__code__
        self.step = mj.mj_step.__code__
        self.next = policy.PolicySession.next_move.__code__
        self.observe = policy.PolicySession.observe_after_move.__code__
        self.waypoints = policy.move_waypoints.__code__
        self.mode = 'before'
        self.nsteps = 0

    def install(self):
        def add(code):
            if not code.co_filename.startswith(ROOT) or code.co_name.startswith('<'):
                return
            mask = START
            if code in (self.run, self.step, self.next, self.detect, self.match, self.waypoints, self.observe) or \
                    code.co_name in ('_apply_ctrl', 'render_top', 'build_model'):
                mask |= END
            if code in (self.detect, self.match, self.run) or code.co_name == 'move_to_q':
                mask |= LINE
            self.codes[code] = mask
            for inner in code.co_consts:
                if isinstance(inner, CodeType):
                    add(inner)

        for mod in (sim_env, sim_world, policy, control, mj):
            for item in vars(mod).values():
                if getattr(item, '__module__', None) != mod.__name__:
                    continue
                if inspect.isfunction(item):
                    add(item.__code__)
                elif inspect.isclass(item):
                    for name, fn in vars(item).items():
                        if isinstance(fn, (staticmethod, classmethod)):
                            fn = fn.__func__
                        if inspect.isfunction(fn):
                            add(fn.__code__)
        M.use_tool_id(self.id, 'SO-101 foam letters')
        for kind, callback in ((START, self.enter), (END, self.leave), (LINE, self.line)):
            M.register_callback(self.id, kind, callback)
        for code, mask in self.codes.items():
            M.set_local_events(self.id, code, mask)

    def remove(self):
        for code in self.codes:
            M.set_local_events(self.id, code, 0)
        for kind in (START, END, LINE):
            M.register_callback(self.id, kind, None)
        M.free_tool_id(self.id)

    def stop(self, f, line, kind, *, tick=None, block=True, **kwargs):
        # Map to the expression just evaluated. A line event precedes its
        # statement. For a completed call we show its return site or caller.
        t = max(0, (mj.body.steps - 200) // 10) if mj.body else 0
        event = dict(kind=kind, idx=self.seq, raw=line, file=f.f_code.co_filename[len(ROOT):],
                     tick=t, cycle=str(t if tick is None else tick), owner=path(f),
                     move=self.move, mode=self.mode, frame=self.frame,
                     calls=[dict(path=p, n=n) for p, n in self.calls.items()],
                     yieldFrame=block, **kwargs)
        self.calls.clear()
        self.seq += 1
        if kind == 'done':
            self.final = packet(dict(event, last=True))
        elif self.live:
            if not run_sync(js.foamGate(packet(event))):
                raise Cancelled()
        else:
            js.foamCollect(packet(event))

    def enter(self, code, offset):
        if code is self.step:
            self.nsteps += 1
            return
        if code.co_name == 'move_to_q':
            self.starting_stage = True
        p = path(sys._getframe(1))
        self.calls[p] = self.calls.get(p, 0) + 1

    def leave(self, code, offset, result):
        if code is self.step and mj.body.pending:
            return
        f = sys._getframe(1)
        parent = f.f_back
        if code is self.step:
            line = parent.f_lineno
            self.calls[path(f)] = count = self.nsteps
            self.nsteps = 0
            if line == 174:
                self.stop(parent, line, 'start', substeps=count)
            elif line == 258:
                i = parent.f_locals['i'] + 1
                self.stop(parent, line, 'rest', substeps=count, hold=i, block=i % 3 == 0)
            else:
                assert line in (216, 223)
                s = parent.f_locals
                index = s['i'] + int(line == 223)
                end = index == s['steps' if line == 216 else 'hsteps']
                self.stop(parent, line, 'hold' if line == 223 else 'motion', stage=s['stage'],
                          substeps=count, index=index, block=end or index % 3 == 0)
        elif code.co_name == '_apply_ctrl':
            line = parent.f_lineno
            assert line in (214, 221)
            s = parent.f_locals
            self.stop(parent, line, 'holdCommand' if line == 221 else 'command',
                      tick=1 + (mj.body.steps - 200) // 10, stage=s['stage'],
                      request=f.f_locals['q_cmd'], ctrl=mj.body.ctrl, block=False)
        elif code.co_name == 'build_model':
            # The caller has already sampled calibration, glare and motor bias.
            a = parent.f_locals
            self.stop(f, 346, 'model', friction=a['fric'], density=a['dens'],
                      light=a['lgain'], mat=a['board_z_mm'], jitter=[a['cam_jx'], a['cam_jy']],
                      bias=np.rad2deg(a['q_bias']), wb=a['wb_bgr'].ravel(),
                      glare=[a['glare_cx'], a['glare_cy'], a['glare_amp'], a['glare_sig']])
        elif code.co_name == 'render_top':
            self.frame += 1
            self.mode = {232:'before', 240:'after', 252:'rest', 261:'verify'}[parent.f_lineno]
            if self.mode == 'before':
                self.move = parent.f_locals['move_idx']
            preview = cv2.resize(result, (384, 216), interpolation=cv2.INTER_AREA)
            host.overlay(cv2.cvtColor(preview, cv2.COLOR_BGR2RGB))
            self.stop(f, 185, 'exposure', size=result.shape)
        elif code is self.match:
            a = f.f_locals
            item = next(blob for group in parent.f_locals['blobs'].values() for blob in group
                        if blob['obs'] is a['obs_mask'])
            host.overlay(np.packbits(np.stack((a['o'], self.best))))
            self.stop(f, 165, 'fit', letter=a['lbl'], yaw=result[0], overlap=result[1],
                      width=a['o'].shape[1], x=item['x'], y=item['y'], holes=item['holes'])
            self.best = None
        elif code is self.detect:
            self.stop(f, 289, 'letters', found=result)
        elif code is self.next:
            self.stop(f, 696, 'plan', plan=vars(result) if result else None)
        elif code is self.waypoints:
            self.stop(f, 766, 'targets', targets=result, z=f.f_locals['calib']['grasp_z_mm'])
        elif code is self.observe:
            a = f.f_locals
            memory, letter = a['self'], a['lbl']
            retry = sorted(memory.failed_grasps.get(letter, set()))
            self.stop(f, f.f_lineno, {708:'lost', 720:'slip', 733:'update'}[f.f_lineno],
                      letter=letter, shift=result, planned=a.get('planned_dist'),
                      blocked=retry, height=memory.Z_RETRY_CYCLE[memory.z_retry_idx],
                      bias=memory.place_bias.get(letter), corrected='nx' in a)
        elif code is self.run:
            a = f.f_locals
            self.stop(f, 289, 'done', result=result, vis=a['vis_eval']['letters'],
                      driftYaw=a['max_drift_deg'], gt=a['gt_t1'])

    def line(self, code, line):
        if code is self.match:
            # A successful IoU comparison enters the assignment on 155 or
            # 164. Retain this exact rotated mask before the next candidate.
            if line in (155, 164):
                self.best = sys._getframe(1).f_locals['rot']
        elif code is self.detect and line == 192:
            a = sys._getframe(1)
            masks = a.f_locals['color_masks']
            screen = np.zeros((policy.ORTHO_H, policy.ORTHO_W), np.uint8)
            for i, mask in enumerate(masks.values(), 1):
                screen[mask] = i
            host.overlay(screen)
            self.stop(a, 186, 'colors', counts=[int(x.sum()) for x in masks.values()])
        elif code.co_name == 'move_to_q' and line == 211 and self.starting_stage:
            self.starting_stage = False
            a = sys._getframe(1)
            v = a.f_locals
            self.stop(a, 210, 'stage', steps=v['steps'], stage=v['stage'], target=v['q_target'],
                      start=v['q_start'], hold=v['hold_sec'])
        elif code is self.run and line == 278:
            a = sys._getframe(1)
            v = a.f_locals
            self.stop(a, 277, 'verify', vision=v['vis_eval'], physical=v['gt_eval'],
                      drift=v['max_drift_mm'], driftYaw=v['max_drift_deg'],
                      settled=v['settle_ok'], upright=v['upright_ok'])


def run(scene, live):
    trace = Trace(live)
    trace.install()
    try:
        simulate(scene)
        return trace.final
    except Cancelled:
        return None
    finally:
        trace.remove()
        mj.body = None
        gc.collect()
