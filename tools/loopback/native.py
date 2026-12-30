"""Independent reference. No tracing adapter or JS is imported in this process."""

from __future__ import annotations

import inspect
import json
import platform
from pathlib import Path
import runpy
import sys

WEB = Path(__file__).resolve().parents[2] / "docs" / "lab" / "loopback"
sys.path.insert(0, str(WEB))

from loopback_hl.audit import PerturbationAuditor, PerturbationConfig
from loopback_hl.complex_tasks import get_complex_task
from loopback_hl.tasks import get_task
from prepare import modes, TASKS

CFG = PerturbationConfig()
CONDITIONS = {
    "clean": {},
    "round": {"rounding_jitter": True},
    "noise": {"obs_noise_std": CFG.obs_noise_std},
    "sticky": {"sticky_action_prob": CFG.sticky_prob},
    "shift": {},
    "ood": {"ood_scale": CFG.ood_scale},
}
OUTPUTS = {
    "lander": "x_pos y_alt vx vy theta omega wind px health thr trq eff_thrust ax ay target_y crash_pen step_rewards",
    "corridor": "y_pos vel drift px act thrust wall_factor reward_sum",
    "navigation": "x_pos y_pos vx vy ux uy d_goal d_haz haz_pen ep_sum",
    "rail": "x_pos vel rho bias px u_act du reward_sum",
}


def episode(key, task, policy, seed, settings):
    """Observe the unmodified batch function at the loop back edge."""
    evaluate = task._episode_evaluator
    block, first = inspect.getsourcelines(evaluate)
    edge, = [first + n for n, src in enumerate(block) if "for step_idx in range(" in src]
    sticky, = [first + n for n, src in enumerate(block) if " = prev_" in src]
    fields = OUTPUTS[key].split()
    raw, steps = [], []
    reused = False

    def read(obs):
        result = policy(obs)
        raw.append(result)
        return result

    def watch(frame, event, arg):
        nonlocal reused
        if event != "line":
            return watch
        if frame.f_lineno == sticky:
            reused = True
        if frame.f_lineno == edge and len(raw) > len(steps):
            state = frame.f_locals
            assert len(steps) == state["step_idx"]
            steps.append({
                "obs": state["obs"], "raw": raw[-1], "selected": state["selected"],
                "reused": reused, **{name: state[name] for name in fields}
            })
            reused = False
        return watch

    def select(frame, event, arg):
        return watch if event == "call" and frame.f_code is evaluate.__code__ else None

    untraced = task.evaluate_episode_batch(policy, (seed,), **settings)
    sys.settrace(select)
    try:
        traced = task.evaluate_episode_batch(read, (seed,), **settings)
    finally:
        sys.settrace(None)
    assert untraced == traced and len(raw) == len(steps) > 0
    return {"score": untraced, "frames": steps}


def record():
    assert Path(inspect.getsourcefile(get_task)).resolve() == WEB / "loopback_hl/tasks.py"
    data = dict(python=platform.python_version(), runs=[], audits={})
    for short, name in TASKS.items():
        task = get_complex_task(name) if short == "lander" else get_task(name)
        auditor = PerturbationAuditor(task)
        reports, train = {}, {}
        records = json.loads((Path(__file__).parent / "ledgers" / (short + ".json")).read_text())["records"]
        for mode in modes(short):
            artifact = runpy.run_path(str(WEB / "programs" / (short + "_" + mode + ".py")))
            assert artifact["self_test"]() and artifact["PROVENANCE_MANIFEST"]["task_name"] == name
            policy = artifact["predict_raw"]
            baseline = {"anchor": None, "first": "anchor", "candidate": "static"}.get(
                mode, "first" if short == "lander" else "anchor")
            report = auditor.evaluate_policy(policy, baseline_report=reports.get(baseline))
            reports[mode] = report
            train[mode] = task.evaluate_clean_train(policy)
            delta = None if baseline is None else train[mode] - train[baseline]
            if mode != "anchor":
                step = 1 if mode == "candidate" or (short == "lander" and mode != "first") else 0
                record = records[step]
                for field, score in [
                    ("train_score_diff", delta),
                    ("robustness_score", report.robustness_score),
                    ("clean_score", report.clean_score),
                    ("brittleness_gap", report.brittleness_gap)
                ]:
                    assert abs(record[field] - score) < 1e-10, (short, mode, field, score)
                assert (delta >= 1e-9 and report.passed) == (record["status"] == "ACCEPTED")
            data["audits"][short + "_" + mode] = {
                **report.to_dict(), "training_score": train[mode], "training_delta": delta
            }
            for condition, settings in CONDITIONS.items():
                seeds = CFG.shifted_seeds if condition == "shift" else CFG.held_out_seeds
                for seed in seeds:
                    data["runs"].append(dict(
                        task=short, mode=mode, condition=condition, seed=seed,
                        **episode(short, task, policy, seed, settings)
                    ))
    return data


if __name__ == "__main__":
    json.dump(record(), sys.stdout, allow_nan=False, separators=(",", ":"))
