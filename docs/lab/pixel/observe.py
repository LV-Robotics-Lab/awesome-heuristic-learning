"""Selected returns from live Python frames. No repeated policy calls."""
import base64
import sys
from pathlib import Path

import numpy as np


def finite(value):
    return float(value) if value is not None and np.isfinite(value) else None


def vector(value):
    return None if value is None else [float(v) for v in value]


def image(grid):
    raw = np.clip(np.rint(grid), 0, 255).astype(np.uint8).tobytes()
    return base64.b64encode(raw).decode("ascii")


def properties(name, args, value):
    obj = args.get("self")
    if name == "reset":
        return [args["seed"], vector(value[0]["agent_pos"])]
    if name == "make_observation":
        return [int(value.action_index), vector(value.robot_state)]
    if name == "_update_agent":
        return [vector(obj.agent_x), finite(obj.fs["agent_pred_err"])]
    if name == "evidence":
        return [int((value > .5).sum()), image(value * 255)]
    if name == "global_candidates":
        return [len(obj.templates), len(value)]
    if name == "_fit":
        return [vector(value[0]), finite(value[1])]
    if name == "measure":
        pose, meta = value
        return [vector(pose), meta["used_global"], finite(meta["rms"]),
                int(meta["n_evidence"]), finite(meta.get("support"))]
    if name == "accept":
        return [bool(value)]
    if name == "_update_block":
        fs = obj.fs
        return [vector(fs["block_pose"]), fs["block_source"], finite(fs["E"])]
    if name == "_evaluate":
        if value is None:
            return [0, 0]
        return [int(np.isfinite(value["J"]).sum()), int(value["J"].size)]
    if name == "_lookahead":
        return [len(value)]
    if name == "plan":
        if value is None:
            return []
        return [value["mode"], value["edge"], len(value["cmds"]), finite(value["E_pred"])]
    if name == "_track_progress":
        return [args["reason"], int(obj.no_progress)]
    if name == "_escape":
        return [finite(args["d_disc"])]
    if name == "_hold_plan":
        return [len(value["cmds"])]
    if name == "_replan":
        return [args["reason"], obj.skill, int(obj.n_replans)]
    if name == "_decide":
        return [obj.skill, args.get("reason"), int(obj.plan_k)]
    if name in ("predict", "check_actions"):
        return [int(value.shape[0]), vector(value[0]), str(value.dtype)]
    if name == "model_step":
        return [vector(args["a"][0]), vector(value[0][0]), vector(value[1][0])]
    if name == "_propagate":
        return [vector(args["a"]), vector(obj.block_pred)]
    if name == "on_action_issued":
        return [int(obj.n_issued), int(obj.plan_k)]
    if name == "step":
        return [vector(args["action"]), finite(value[4]["coverage"])]
    raise AssertionError(name)


class Observer:
    def __init__(self, environment, runtime):
        self.pending = []
        self.mon = sys.monitoring
        self.slot = self.mon.PROFILER_ID
        self.mon.use_tool_id(self.slot, "Push-T call sites")
        self.mon.register_callback(self.slot, self.mon.events.PY_RETURN, self.on_return)
        self.dynamic = []
        for method in (environment.reset, environment.step, runtime.make_observation, runtime.check_actions):
            self.enable(method.__code__)

    def enable(self, code):
        self.mon.set_local_events(self.slot, code, self.mon.events.PY_RETURN)

    def bind(self, policy):
        for code in self.dynamic:
            self.mon.set_local_events(self.slot, code, 0)
        self.dynamic.clear()
        # Each fresh run_worker loads a new top-level Policy class.
        methods = (
            (policy, "predict _update_agent _update_block _decide _replan _track_progress "
                     "_hold_plan _escape _propagate on_action_issued"),
            (policy.vision, "measure global_candidates evidence _fit accept"),
            (policy.planner, "plan _evaluate _lookahead"),
            (policy.model, "step"),
        )
        for instance, names in methods:
            for name in names.split():
                code = getattr(instance, name).__code__
                self.enable(code)
                self.dynamic.append(code)

    def on_return(self, code, offset, value):
        live = sys._getframe(1)
        caller = live.f_back
        name = code.co_name
        if code.co_qualname == "PushModel.step":
            # Exclude the planner’s counterfactual rollouts from the live command track.
            if caller.f_code.co_name != "_propagate":
                return
            name = "model_step"
        stack = []
        frame = live
        while frame is not None:
            stack.append(frame.f_code.co_qualname)
            if stack[-1] == "run_worker":
                break
            frame = frame.f_back
        if frame is None:
            return
        # The call site, including a different line for retries, is read
        # from the live caller. The source file is the one being executed.
        path = Path(caller.f_code.co_filename).name
        data = properties(name, live.f_locals, value)
        self.pending.append(dict(key=name, path=stack[::-1], file=path,
                                 line=caller.f_lineno, data=data))

    def drain(self):
        events, self.pending = self.pending, []
        return events
