"""Observe selected original Python calls. Every checkpoint lives on a real active stack."""
import atexit
import gc
from hashlib import sha256
import inspect
import js
from pyodide.ffi import run_sync
import so101_mj as host
from gso101 import motion, kinematics, swap as slide, stack as rings

ROOT = '/so101/'
M = sys.monitoring
START, END, LINE = M.events.PY_START, M.events.PY_RETURN, M.events.LINE
TICK = motion.Executor.tick.__code__
STEP = world.SimWorld.tick.__code__


class Cancelled(BaseException):
    pass


def describe(view):
    if view is None:
        return None
    if hasattr(view, 'bar'):
        return dict(xy=view.xy_mm, yaw=view.yaw_deg, bar=view.bar, note=view.note)
    return dict(rings=view.rings, peg=view.peg, on=view.on, note=view.note)


def path(f):
    names = []
    while f is not None:
        c = f.f_code
        if c.co_filename.startswith(ROOT):
            names.append(c.co_qualname.replace('.<locals>.', '.'))
        f = f.f_back
    return ' › '.join(names[::-1])


def packet(obj):
    return json.dumps(obj, default=lambda x: x.tolist(), allow_nan=False, separators=(',', ':'))


class Stops:
    def __init__(self, mode, live):
        self.live, self.mode = live, mode
        self.stack = mode == 'stack'
        self.seq = self.tick = self.images = 0
        self.paths, self.w, self.final = {}, None, None
        self.root = stack.trial.__code__ if self.stack else swap.trials.__code__
        self.id = next(i for i in range(5, -1, -1) if M.get_tool(i) is None)
        self.codes = {}

    def add(self, fn, events):
        code = fn.__code__
        self.codes[code] = self.codes.get(code, 0) | events

    def install(self):
        # Capture method entries and a few library boundaries. A row's call
        # counts include only entries selected here, since the previous stop.
        for name, module in list(sys.modules.items()):
            if not module or not name.startswith(('gso101.', 'sim.')):
                continue
            if name.endswith(('.arm_cal', '.camera_cal', '.rehearse')):
                continue
            for k, fn in vars(module).items():
                if getattr(fn, '__module__', None) != name:
                    continue
                if inspect.isfunction(fn):
                    self.add(fn, START)
                elif inspect.isclass(fn):
                    for method in vars(fn).values():
                        if inspect.isfunction(method) and method.__code__.co_filename.startswith(ROOT):
                            self.add(method, START)
        for fn in (mujoco.mj_forward, mujoco.mj_rne, mujoco.mj_kinematics,
                   mujoco.mj_jac, mujoco.Renderer.update_scene, mujoco.Renderer.render):
            self.add(fn, START)
        for fn in (mujoco.mj_step, swap.bench, stack.bench, swap.trials, stack.trial, swap.SlotWorld.set_box,
                   stack.RingWorld.lay, world.SimWorld.frame, world.SimWorld.read, world.SimWorld.write,
                   slide.Swapper.look, rings.Stacker.look, slide.Swapper.plan, slide.Swapper._draw,
                   slide.Swapper._drop, slide.Swapper._adjust, rings.Stacker.plan,
                   rings.Stacker._threaded, rings.Stacker.stack, rings.Stacker._let_drop):
            self.add(fn, END)
        for fn in (swap.trials, stack.trial):
            self.add(fn, LINE)
        M.use_tool_id(self.id, 'SO-101 simulation checkpoints')
        M.register_callback(self.id, START, self.enter)
        M.register_callback(self.id, END, self.leave)
        M.register_callback(self.id, LINE, self.line)
        for code, mask in self.codes.items():
            M.set_local_events(self.id, code, mask)

    def remove(self):
        for code in self.codes:
            M.set_local_events(self.id, code, 0)
        for event in (START, END, LINE):
            M.register_callback(self.id, event, None)
        M.free_tool_id(self.id)
        if self.w is not None:
            if self.w._renderers:
                self.w.close()
            atexit.unregister(self.w.close)

    def stop(self, f, kind, **data):
        # Reads and writes belong to the pending control interval. Reports,
        # photos and decisions use the number of completed intervals.
        cycle = self.tick + (kind in ('sense', 'command'))
        item = dict(kind=kind, idx=self.seq, pos=f.f_lineno, file=f.f_code.co_filename[len(ROOT):],
                    owner=path(f), calls=[dict(path=p, n=n) for p, n in self.paths.items()],
                    tick=self.tick, cycle=str(cycle), **data)
        self.paths.clear()
        self.seq += 1
        if kind == 'done':
            item['last'] = True
            self.final = packet(item)
        elif self.live:
            if not run_sync(js.so101Gate(packet(item))):
                raise Cancelled()
        else:
            js.so101Collect(packet(item))

    def enter(self, code, offset):
        f = sys._getframe(1)
        name = code.co_qualname
        p = path(f)
        self.paths[p] = self.paths.get(p, 0) + 1
        if self.w is None:
            return
        caller = f.f_back
        at = caller.f_lineno
        if name == 'Swapper._grasp' and at == 218:
            self.stop(caller, 'grasp', to=f.f_locals['to'])
        elif name == 'Swapper._aim' and at in (428, 431):
            a = caller.f_locals
            self.stop(caller, 'aim', side=a['side'], attempt=a['n']+1, offset=a['off'], xy=f.f_locals['seat'].xy)
        elif name == 'Swapper._release' and at == 229:
            self.stop(caller, 'release', side=f.f_locals['side'])
        elif name == 'Swapper._try' and at == 233:
            self.stop(caller, 'realign', side=f.f_locals['side'])
        elif name == 'Stacker.pick' and at == 440:
            a = f.f_locals
            self.stop(caller, 'pick', ring=a['name'], xy=a['xy'], turn=a['turn'])
        elif name == 'Stacker.hang' and at == 450:
            a = f.f_locals
            self.stop(caller, 'scoop', ring=caller.f_locals['name'], xy=a['peg'], side=a['side'],
                      deeper=a['deeper'], attempt=caller.f_locals['n']+1)
        elif name == 'Stacker._hop' and at == 1018:
            self.stop(caller, 'hop', xy=caller.f_locals['goal'])

    def leave(self, code, offset, value):
        f = sys._getframe(1)
        caller, name = f.f_back, code.co_qualname
        at = caller.f_lineno
        if name == 'mj_step':
            p = path(f)
            self.paths[p] = self.paths.get(p, 0) + 1
            self.stepped(caller)
        elif code is self.root:
            self.stop(f, 'done', result=[value] if self.stack else value)
        elif name == 'bench' and caller.f_code is self.root:
            w, robot = value
            self.w = w
            # Expose the physical values sampled in bench(). Keep these and
            # the measured body coordinates strictly on the inspection side.
            config = dict(f.f_locals['kw'], table=w.table_z)
            if self.stack:
                config.update(base=w.parts.base_height,
                              stride=w.parts.rings['flat'].height,
                              hole=w.parts.rings['flat'].hole, post=w.parts.post)
            else:
                g = w.geo
                config.update(bar=g.bar, box=g.box, slot=g.slot, left=g.y('left'), right=g.y('right'))
            self.stop(caller, 'setup', config=config, transform=robot.cam.correction, offset=w.offset,
                      hz=1/(w._sub*w.model.opt.timestep), sub=w._sub)
        elif self.w is None:
            return
        elif name in ('SlotWorld.set_box', 'RingWorld.lay') and caller.f_code is self.root:
            a = caller.f_locals
            self.stop(caller, 'layout', round=a.get('i', 0)+1,
                      parts=a['spots'] if self.stack else [*self.w.box, f.f_locals['bar']])
        elif name == 'SimWorld.frame':
            pixels, stamp = value
            self.images += 1
            # The original array is passed to the policy untouched. Save a
            # lossless copy only when the published code requested a frame.
            ok, png = cv2.imencode('.png', pixels, [cv2.IMWRITE_PNG_COMPRESSION, 1])
            if not ok:
                raise RuntimeError('PNG encoding')
            host.image(png)
            self.stop(f, 'camera', number=self.images, camera=f.f_locals['name'],
                      stamp=stamp, digest=sha256(pixels).hexdigest())
        elif name == 'SimWorld.read' and caller.f_code is TICK:
            job = caller.f_locals['self']._job
            self.stop(caller, 'sense', encoder=value, job=type(job).__name__.lstrip('_') if job else 'Hold')
        elif name == 'SimWorld.write' and caller.f_code is TICK:
            a = caller.f_locals
            s = a['self']
            self.stop(caller, 'command', goal=f.f_locals['goal'], ref=s.ref, correction=s.droop, kick=a['kick'],
                      error=a['err'], ctrl=self.w.data.ctrl)
        elif name in ('Swapper.look', 'Stacker.look') and caller.f_code is self.root:
            scene, view = value
            self.stop(caller, 'seen', estimate=describe(view), notes=scene.notes)
        elif name == 'Swapper.plan' and at == 279:
            xy, yaw, pose = value
            self.stop(caller, 'ik', xy=xy, yaw=yaw, grip_pose=pose)
        elif name == 'Swapper._draw' and at == 221:
            self.stop(caller, 'pull', xy=value.xy, yaw=value.yaw_deg, height=value.height)
        elif name == 'Swapper._adjust' and at == 433:
            self.stop(caller, 'adjust', xy=f.f_locals['seat'].xy)
        elif name == 'Swapper._drop' and at == 435:
            self.stop(caller, 'depth', depth=value, limit=slide.SUNK)
        elif name == 'Stacker.plan' and at == 439:
            self.stop(caller, 'turn', ring=f.f_locals['name'], yaw=value)
        elif name == 'Stacker._threaded' and at == 1023:
            self.stop(caller, 'through', through=bool(value), height=f.f_locals['fall']['to_mm'])
        elif name == 'Stacker._let_drop' and at == 1031:
            self.stop(caller, 'drop', released=bool(value))
        elif name == 'Stacker.stack' and caller.f_code is self.root:
            self.stop(caller, 'placed', ring=value['ring'], tries=value['tries'])

    def line(self, code, pos):
        f = sys._getframe(1)
        if self.w is None:
            return
        if not self.stack and pos == 98:
            self.stop(f, 'scored', result=[f.f_locals['r']])
        elif pos == (101 if self.stack else 93):
            e = f.f_locals['exc']
            self.stop(f, 'fault', reason=type(e).__name__ + ': ' + str(e))

    def stepped(self, f):
        if f.f_code is not STEP or self.w is None:
            return
        a = f.f_locals
        if a['i'] + 1 != self.w._sub:
            return
        self.tick += 1
        self.stop(f, 'step', cycleEnd=True, stepCount=self.w._sub)


def browser(mode, seed, value, live):
    monitor = Stops(mode, live)
    monitor.install()
    try:
        if mode == 'swap':
            swap.trials(seed, gap=value if value > 0 else None)
        else:
            stack.trial(seed, drift=value)
        return monitor.final
    except Cancelled:
        return None
    finally:
        monitor.remove()
        gc.collect()
