"""Two live, independently seeded evaluators and one traced controller."""

from functools import lru_cache
import json
from pathlib import Path
import runpy
import sys

from loopback_hl.audit import PerturbationAuditor, PerturbationConfig
from loopback_hl.complex_tasks import get_complex_task
from loopback_hl.tasks import get_task
from observe import Observe, REWARDS, SEPARATOR, callers

ROOT = Path(__file__).resolve().parent
TASKS = {
    "lander": get_complex_task("sensor_fusion_lander"),
    "corridor": get_task("quantized_corridor"),
    "navigation": get_task("sticky_navigation"),
    "rail": get_task("regime_stabilizer"),
}
CFG = PerturbationConfig()
CONDITIONS = {
    # Same positional arguments as TaskSpec.evaluate_episode_batch.
    "clean":  (False, 0., 0., 1.),
    "round":  (True,  0., 0., 1.),
    "noise":  (False, CFG.obs_noise_std, 0., 1.),
    "sticky": (False, 0., CFG.sticky_prob, 1.),
    "shift":  (False, 0., 0., 1.),
    "ood":    (False, 0., 0., CFG.ood_scale),
}
FIELDS = (
    "horizon step_idx x_pos y_pos y_alt vx vy theta omega vel wind px health "
    "eff_thrust thr trq ax ay obs selected crash_pen step_rewards target_y "
    "touchdown err drift act thrust wall_factor reward_sum goal_x hazard_radius "
    "d_goal d_haz haz_pen ep_sum ux uy rho bias u_act du"
).split()
OPTIONAL = {"haz_pen", "crash_pen"}
HELPERS = {
    "select_action", "project_output", "_require_float_sequence",
    "_validate_obs", "_normalize_vec", "_compute_dynamic_weights",
    "gauss", "sin", "cos", "tanh", "exp", "sqrt", "fsum", "hypot", "ceil",
    "floor", "fabs", "copysign", "random", "round",
}


def dumps(obj):
    return json.dumps(obj, allow_nan=False, separators=(",", ":"))


@lru_cache(maxsize=16)
def program(bench, mode):
    allowed = ("anchor", "static", "dynamic", "first" if bench == "lander" else "candidate")
    if mode not in allowed or bench not in TASKS:
        raise ValueError("Unknown program")
    path = ROOT / "programs" / (bench + "_" + mode + ".py")
    module = runpy.run_path(str(path))
    if module["PROVENANCE_MANIFEST"]["task_name"] != TASKS[bench].contract.name:
        raise ValueError("Program and simulator disagree")
    if not module["self_test"]():
        raise ValueError("Loopback artifact integrity or golden probe failure")
    return module


@lru_cache(maxsize=16)
def audit(bench, mode):
    # Only evaluate_policy. Construction and all sandbox work ran upstream in
    # CPython during the build. No untrusted proposals reach this interpreter.
    task = TASKS[bench]
    policy = program(bench, mode)["predict_raw"]
    baseline = {"anchor": None, "first": "anchor", "candidate": "static"}.get(
        mode, "first" if bench == "lander" else "anchor")
    previous, training = (None, None) if baseline is None else audit(bench, baseline)
    report = PerturbationAuditor(task).evaluate_policy(policy, baseline_report=previous)
    score = task.evaluate_clean_train(policy)
    return report, score


def audit_result(bench, mode):
    report, score = audit(bench, mode)
    prior = {"anchor": None, "first": "anchor", "candidate": "static"}.get(
        mode, "first" if bench == "lander" else "anchor")
    return {
        **report.to_dict(), "training_score": score,
        "training_delta": None if prior is None else score - audit(bench, prior)[1],
    }


def state(reading):
    src = reading.frame
    return {name: src[name] for name in FIELDS if name in src}


@lru_cache(maxsize=16)
def build(bench, mode):
    """Interleave source regions in call order, keeping branch destinations."""
    env = TASKS[bench]._episode_evaluator
    module = program(bench, mode)
    points, ghost_points = [], []
    path = Path(env.__code__.co_filename)
    main = Observe(path, points, main=True, environment=True).compile(env.__globals__, env.__name__)
    ghost = Observe(path, ghost_points, main=False, environment=True).compile(env.__globals__, env.__name__)
    assert points == ghost_points
    policy = Observe(Path(module["__file__"]), points, main=True, environment=False).compile(module)
    split = next(p["line"] for p in points if p["key"] == "selected")

    def location(i):
        p = points[i]
        if p["fn"] == env.__name__:
            group = 0 if p["line"] < split else 5
        elif p["fn"] == "anchor_h0":
            group = 1
        elif p["fn"] == "delta":
            group = 3
        else:
            group = 2 if p["key"] in {"base", "dyn_w"} else 4
        return group, p["line"]

    order = sorted(range(len(points)), key=location)
    mapping = {old: new for new, old in enumerate(order)}
    rows = [points[i] for i in order]
    return main, policy, ghost, mapping, rows


def ended(gen, value):
    """Check the evaluator's actual return on the same resume as its final line."""
    try:
        next(gen)
    except StopIteration as stop:
        if stop.value == value:
            return
    raise RuntimeError("Evaluator did not return its displayed score")


class Session:
    def __init__(self):
        self.main = self.ghost = None
        self.calls = []

    def close(self):
        for gen in (self.main, self.ghost):
            if gen is not None:
                gen.close()
        self.main = self.ghost = None

    def audit(self, bench, mode):
        return dumps(audit_result(bench, mode))

    def direct(self, bench, mode, stress, seed):
        """Test oracle. No renderer calls this path or consumes this result."""
        jitter, noise, sticky, scale = CONDITIONS[stress]
        return TASKS[bench].evaluate_episode_batch(
            program(bench, mode)["predict_raw"], (seed,),
            rounding_jitter=jitter, obs_noise_std=noise,
            sticky_action_prob=sticky, ood_scale=scale,
        )

    def reset(self, bench, mode, stress, seed):
        if seed not in (CFG.shifted_seeds if stress == "shift" else CFG.held_out_seeds):
            raise ValueError("Seed does not belong to the chosen split")
        self.close()
        other = "static" if mode in {"anchor", "candidate"} else "anchor"
        main, policy, ghost, self.mapping, self.rows = build(bench, mode)
        inputs = ((seed,), *CONDITIONS[stress])
        self.main = main(policy, *inputs)
        self.ghost = ghost(program(bench, other)["predict_raw"], *inputs)
        a, b = next(self.main), next(self.ghost)
        assert a.point == b.point == -1
        self.state, self.other = state(a), state(b)
        assert self.state == self.other
        self.reused = False
        self.raw = None
        self.done = False
        return dumps({
            "rows": self.rows, "state": self.state, "other": self.other,
            "against": other, "python": sys.version.split()[0],
            "weights": [w for _, w in program(bench, mode)["_ACTIVE_DELTAS"]],
        })

    def profile(self, frame, event, arg):
        """Selected actual helper entries only, on the foreground call path."""
        if event == "call":
            name = frame.f_code.co_name
            frame = frame.f_back
        elif event == "c_call":
            name = arg.__name__
        else:
            return
        if name not in HELPERS or frame is None:
            return
        parent = callers(frame)
        if not parent and frame.f_code.co_name == "select_action":
            parent = callers(frame.f_back) + ["select_action"]
        if parent:
            self.calls.append(SEPARATOR.join([*parent, name]))

    def advance_peer(self, key):
        # Hazard/crash penalties depend on this controller's own position.
        # Match only unconditional events. A skipped conditional operation on
        # either side must never skip a solver update on the other side.
        if key in OPTIONAL:
            return
        while True:
            result = next(self.ghost)
            other_key = self.rows[self.mapping[result.point]]["key"]
            if other_key not in OPTIONAL:
                break
        if key != other_key:
            raise RuntimeError(f"Control flow mismatch: {key}, {other_key}")
        self.other = state(result)
        if key == "score":
            self.other["score"] = result.value
            ended(self.ghost, result.value)

    def resume(self):
        if self.done:
            raise RuntimeError("Episode has already finished")
        self.calls.clear()
        previous = sys.getprofile()
        sys.setprofile(self.profile)
        try:
            result = next(self.main)
        finally:
            sys.setprofile(previous)
        line = self.mapping[result.point]
        key = self.rows[line]["key"]
        if key == "predict_raw":
            self.raw = result.value
        if key in ("apply", "reuse"):
            self.reused = key == "reuse"
        if result.frame is not None:
            self.state = state(result)
            self.advance_peer(key)
            if self.state.get("step_idx") != self.other.get("step_idx"):
                raise RuntimeError("Simulation clocks diverged")
        if key == "score":
            self.state["score"] = result.value
            ended(self.main, result.value)
            self.done = True
        self.state["reused"] = self.reused
        self.state["raw"] = self.raw
        finish_tick = self.done or (
            key in REWARDS and self.state["step_idx"] + 1 < self.state["horizon"])
        return dumps({
            "line": line, "key": key, "value": result.value,
            "owner": result.owner, "calls": self.calls,
            "detail": result.detail if key in ("prod", "total") else None,
            "state": self.state, "other": self.other,
            "done": self.done, "tick": finish_tick,
        })
