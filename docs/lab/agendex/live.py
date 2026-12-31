"""Monitor real calls in the two pinned Python controllers during a single evaluation."""
import sys
from types import FunctionType

from cloud_grasp import arm, policy
from dynamic_grasping import candidate4


class Live:
    def __init__(self, emit):
        self.emit = emit
        self.lines = []
        self.stop = None
        self.roots = {candidate4.Dynamic.step.__code__, candidate4.Dynamic.ready.__code__}
        self.approach = {
            candidate4._velocity.__code__: 'velocity',
            candidate4.Dynamic._register.__code__: 'register',
        }
        self.inner = policy.Controller.step.__code__
        self.hooks = {f.__code__ for obj in
                      (candidate4, candidate4.Dynamic, candidate4._TrackingController,
                       policy, policy.Controller, arm.Arm)
                      for f in vars(obj).values() if isinstance(f, FunctionType)}
        self.traced = {f.__code__ for f in vars(candidate4.Dynamic).values()
                       if isinstance(f, FunctionType)}
        self.traced.update([candidate4._velocity.__code__, self.inner])
        mon = sys.monitoring
        self.tool = mon.PROFILER_ID
        self.events = (mon.events.PY_START, mon.events.PY_RESUME, mon.events.LINE)
        mon.use_tool_id(self.tool, 'AgenDexGrasp dynamic grasp')
        for event in self.events:
            mon.register_callback(self.tool, event, self.visit if event == mon.events.LINE else self.enter)
        for code in self.hooks:
            events = mon.events.PY_START | mon.events.PY_RESUME
            if code in self.traced:
                events |= mon.events.LINE
            mon.set_local_events(self.tool, code, events)

    def enter(self, code, offset):
        frame, stack = sys._getframe(1), []
        while frame and frame.f_code in self.hooks:
            if frame.f_code in self.roots:
                if stack:
                    self.emit(frame.f_code.co_qualname, ' › '.join(reversed(stack)))
                if code in self.approach:
                    self.stop = self.approach[code]
                break
            stack.append(frame.f_code.co_qualname)
            frame = frame.f_back

    def visit(self, code, line):
        # sourceTrace addresses the second file with a signed index.
        self.lines.append(-line if code is self.inner else line)

    def clear(self):
        self.lines.clear()
        self.stop = None

    def status(self, controller, tick=None):
        record = dict(lines=self.lines.copy(), stop=self.stop, scans=len(controller.history),
                      flowing=bool(controller.flowing))
        if tick is None:
            return record
        record['center'] = controller.centers[tick].tolist()
        if hasattr(controller, 'belt'):
            record.update(flat=controller.flat, belt=bool(controller.belt),
                          plan=controller.wait, close=controller.close)
        c = controller.ctrl
        if c is not None:
            record.update(speed=controller.speed, feasible=bool(c.ok),
                          offset=controller.offset.tolist(), gain=float(c.gain),
                          initial_gain=float(c.initial_gain))
            if c.ok:
                record.update(align=controller.align.tolist(), pre=controller.pre)
        return record

    def close(self):
        mon = sys.monitoring
        for code in self.hooks:
            mon.set_local_events(self.tool, code, 0)
        for event in self.events:
            mon.register_callback(self.tool, event, None)
        mon.free_tool_id(self.tool)
