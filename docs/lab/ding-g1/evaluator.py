"""Track C pre-flight scoring for verified heuristics and trusted RL controllers."""

from __future__ import annotations

import argparse
import json
import math
from dataclasses import asdict, dataclass, replace
from heapq import nlargest
from operator import itemgetter
from pathlib import Path
from time import perf_counter, perf_counter_ns

import numpy as np

from .contract import (
    CLIP_FPS,
    G1_JOINT_NAMES,
    MimicController,
    ValidationResult,
    load_verified_policy,
)
from .sim_env import (
    FRAME_MS,
    RIGS,
    TICKS_PER_FRAME,
    G2DanceEnv,
    G2PerturbConfig,
    load_dance_clip,
)

_SENSOR_NOISE = G2PerturbConfig(
    gyro_noise_std=0.025,
    acc_noise_std=0.15,
    imu_pitch_bias_deg=0.5,
    imu_roll_bias_deg=-0.5,
    q_noise_std=0.003,
    dq_noise_std=0.04,
    noise_seed=42,
)
STAGE_D_PERTURB = replace(_SENSOR_NOISE, kp_scale=0.90)
STAGE_B_GRID = (
    ("lat_10ms", G2PerturbConfig(latency_ms=10)),
    ("lat_20ms", G2PerturbConfig(latency_ms=20)),
    ("mu_0.6", G2PerturbConfig(mu=0.6)),
    ("kp_0.85", G2PerturbConfig(kp_scale=0.85)),
    ("kp_1.15", G2PerturbConfig(kp_scale=1.15)),
    ("mass_plus_1.8kg", G2PerturbConfig(extra_torso_mass_kg=1.8)),
    ("waist_coupling", G2PerturbConfig(waist_coupling=True)),
    (
        "combined",
        G2PerturbConfig(latency_ms=10, mu=0.6, kp_scale=0.90, extra_torso_mass_kg=1.0),
    ),
    ("imu_enc_noise", _SENSOR_NOISE),
    (
        "push_and_noise",
        replace(
            _SENSOR_NOISE,
            pushes=(
                (5.5, 0.15, (0.0, 25.0, 0.0)),
                (13.5, 0.15, (-25.0, 0.0, 0.0)),
            ),
        ),
    ),
)


def _decay(value, full, zero):
    if value is None or not math.isfinite(value):
        return 0.0
    return max(0.0, min(1.0, (zero - value) / (zero - full)))


def _score_episode(ep, nominal):
    frac = ep["completion_frac"]
    shared = (
        4.0 * _decay(ep["q_mae_rad"], 0.05, 0.25)
        + 4.0 * _decay(ep["mpjpe_mm"], 18.0, 100.0)
        + 4.0 * _decay(ep["root_xy_rmse_m"], 0.06, 0.45)
        + 2.0 * _decay(ep["foot_xy_rmse_m"], 0.07, 0.45)
        + _decay(ep["foot_slip_max_mps"], 0.45, 2.50)
        + _decay(ep["waist_roll_peak_nm"], 38.0, 50.0)
        + _decay(ep["hand_self_pen_mm_max"], 0.0, 5.0)
    )
    tilt = _decay(ep["max_tilt_err_deg"], 7.0, 20.0)
    wrist = _decay(ep["wrist_py_abs_max"], 1.50, 2.50)
    if nominal:
        completion = 10.0 if ep["completed"] else 6.5 * frac
        tracking = frac**2 * (
            shared
            + 1.5 * tilt
            + 2.0 * wrist
            + 1.5 * _decay(ep["stance_width_mae_m"], 0.03, 0.22)
            + 2.0 * _decay(ep["pelvis_z_rmse_mm"], 10.0, 55.0)
            + _decay(ep["yaw_err_deg_mean"], 4.0, 25.0)
        )
    else:
        completion = 2.25 if ep["completed"] else 1.50 * frac
        tracking = 2.25 * frac**2 * (shared + 2.0 * tilt + 3.0 * wrist) / 22.0
    return {"completion": completion, "tracking": tracking}


def _score_d(ep):
    frac = ep["completion_frac"]
    pre, policy, post = ep["standby_pre"], ep["policy"], ep["standby_post"]
    return {
        "completion": 4.0 if ep["completed"] else 2.5 * frac,
        "standby_pre": frac**2
        * (
            0.8 * _decay(pre["xy_drift_max_m"], 0.04, 0.12)
            + 0.6 * _decay(pre["max_tilt_err_deg"], 3.0, 8.0)
            + 0.6 * _decay(pre["leg_max_dq_after_2s"], 0.4, 1.2)
        ),
        "policy": 2.0
        * frac**2
        * (
            _decay(policy["q_mae_rad"], 0.05, 0.25)
            + _decay(policy["mpjpe_mm"], 18.0, 100.0)
            + _decay(policy["root_xy_rmse_m"], 0.06, 0.45)
            + _decay(policy["max_tilt_err_deg"], 7.0, 20.0)
        )
        / 4.0,
        "standby_post": frac**2
        * (
            0.5 * _decay(post["xy_drift_max_m"], 0.06, 0.18)
            + 0.5 * _decay(post["max_tilt_err_deg"], 4.0, 10.0)
        ),
        "hardware_safety": frac**2
        * (
            0.7 * _decay(ep["wrist_py_abs_max"], 1.50, 2.50)
            + 0.3 * _decay(ep["hand_self_pen_mm_max"], 0.0, 5.0)
        ),
    }


def _score_c(completed, p95, sloc):
    return {
        "efficiency": 5.0 * _decay(p95, 500.0, 2000.0) if completed else 0.0,
        "compactness": 5.0 * _decay(sloc, 600.0, 1000.0) if completed else 0.0,
    }


@dataclass
class _EstimateErrors:
    z_sq: float = 0.0
    v_sq: float = 0.0
    nz: int = 0
    nv: int = 0

    def sample(self, estimate, data):
        if not estimate:
            return
        if "pelvis_z" in estimate:
            z = float(estimate["pelvis_z"])
            if math.isfinite(z):
                self.z_sq += (z - float(data.qpos[2])) ** 2
                self.nz += 1
        if "v_xy" in estimate:
            v = np.asarray(estimate["v_xy"], dtype=float)
            if v.shape == (2,) and np.isfinite(v).all():
                self.v_sq += float(np.sum((v - data.qvel[:2]) ** 2))
                self.nv += 1

    def report(self):
        return {
            "z_rmse_m": math.sqrt(self.z_sq / self.nz) if self.nz else None,
            "vel_rmse_mps": math.sqrt(self.v_sq / self.nv) if self.nv else None,
            "z_samples": self.nz,
            "vel_samples": self.nv,
        }


def _tracking(samples):
    if not samples:
        return dict.fromkeys(
            (
                "q_mae_rad",
                "q_rmse_rad",
                "mpjpe_mm",
                "root_xy_rmse_m",
                "root_xy_max_m",
                "foot_xy_rmse_m",
                "stance_width_mae_m",
                "max_tilt_err_deg",
                "pelvis_z_rmse_mm",
                "yaw_err_deg_mean",
                "foot_slip_p95_mps",
                "foot_slip_max_mps",
                "waist_roll_peak_nm",
                "wrist_py_abs_max",
                "hand_self_pen_mm_max",
            )
        )

    def mean(key):
        return math.fsum(s[key] for s in samples) / len(samples)

    def rms(key):
        return math.sqrt(math.fsum(s[key] ** 2 for s in samples) / len(samples))

    slip = [s["foot_slip_mps"] for s in samples]
    return {
        "q_mae_rad": mean("q_mae_rad"),
        "q_rmse_rad": rms("q_rmse_rad"),
        "mpjpe_mm": mean("mpjpe_mm"),
        "root_xy_rmse_m": rms("root_xy_err_m"),
        "root_xy_max_m": max(s["root_xy_err_m"] for s in samples),
        "foot_xy_rmse_m": rms("foot_xy_err_m"),
        "stance_width_mae_m": mean("stance_width_err_m"),
        "max_tilt_err_deg": max(s["tilt_err_deg"] for s in samples),
        "pelvis_z_rmse_mm": 1000.0 * rms("pelvis_z_err_m"),
        "yaw_err_deg_mean": math.degrees(
            math.fsum(abs(s["yaw_err_rad"]) for s in samples) / len(samples)
        ),
        "foot_slip_p95_mps": float(np.percentile(slip, 95)),
        "foot_slip_max_mps": max(slip),
        "waist_roll_peak_nm": max(s["waist_roll_abs_nm"] for s in samples),
        "wrist_py_abs_max": max(s["wrist_py_abs_max"] for s in samples),
        "hand_self_pen_mm_max": max(s["hand_self_pen_mm"] for s in samples),
    }


def _segments(clip, samples, fail_frame):
    # As in StepStats.mark, attribute a tick to the frame that started it.
    # Preserve both occurrences of stand_idle rather than overwriting one.
    out, failed = {}, None
    for name, kind, start, end in zip(
        clip["segment_names"],
        clip["segment_kind"],
        clip["segment_start"],
        clip["segment_end"],
        strict=True,
    ):
        start, end = int(start), int(end)
        key = str(name) if name not in out else f"{name}_{start}"
        part = samples[start * TICKS_PER_FRAME : end * TICKS_PER_FRAME]
        if fail_frame is not None and start <= fail_frame < end:
            failed = key
        out[key] = {
            "name": str(name),
            "kind": str(kind),
            "start_frame": start,
            "end_frame": end,
            "steps": len(part),
            "completed": len(samples) >= end * TICKS_PER_FRAME and failed != key,
            **_tracking(part),
        }
    return out, failed


def _telemetry_columns(samples):
    """One entry per control tick in every column, including the terminal tick."""
    columns = {}
    for key, first in samples[0].items():
        if isinstance(first, np.ndarray):
            columns[key] = [row[key].tolist() for row in samples]
        else:
            columns[key] = [row[key] for row in samples]
    return columns


def _top_frames(samples, segments, metric):
    """Rank distinct control frames by their worst tick, including partial frames."""
    rank = itemgetter(metric)
    peaks = (
        max(samples[i : i + TICKS_PER_FRAME], key=rank)
        for i in range(0, len(samples), TICKS_PER_FRAME)
    )
    result = []
    for sample in nlargest(5, peaks, key=rank):
        frame = sample["control_frame_idx"]
        segment = next(
            key
            for key, part in segments.items()
            if part["start_frame"] <= frame < part["end_frame"]
        )
        row = {
            "frame_idx": frame,
            "t_s": sample["t_s"],
            "segment": segment,
        }
        if metric == "wrist_py_abs_max":
            row["wrist_py_abs_max"] = sample["wrist_py_abs_max"]
            row["hand_self_pen_mm"] = sample["hand_self_pen_mm"]
            result.append(row)
            continue
        row["tilt_err_deg"] = sample["tilt_err_deg"]
        if metric == "root_xy_err_m":
            row["root_xy_err_m"] = sample["root_xy_err_m"]
            row["foot_xy_err_m"] = sample["foot_xy_err_m"]
        else:
            row["pelvis_z"] = float(sample["pelvis_pos"][2])
            row["mpjpe_mm"] = sample["mpjpe_mm"]
        result.append(row)
    return result


def _standby(samples, *, pre=False):
    report = {
        "steps": len(samples),
        "xy_drift_max_m": max((s["standby_xy_drift_m"] for s in samples), default=None),
        "max_tilt_err_deg": max((s["tilt_err_deg"] for s in samples), default=None),
        "wrist_py_abs_max": max((s["wrist_py_abs_max"] for s in samples), default=None),
    }
    if pre:
        report["leg_max_dq_after_2s"] = max(
            (s["leg_max_dq"] for s in samples if s["t_s"] >= 2.0), default=None
        )
    return report


def _episode(
    controller,
    rig,
    clip,
    name,
    perturb,
    frame_limit,
    all_times,
    include_telemetry,
    *,
    standby_pre_s=0.0,
    standby_post_s=0.0,
):
    # The plant has its own immutable copy. Neither clip metadata nor sensor
    # array headers can be shared with a policy between trials.
    env = G2DanceEnv(
        rig,
        perturb=perturb,
        clip_data=clip,
        standby_pre_s=standby_pre_s,
        standby_post_s=standby_post_s,
    )
    controller.reset(str(env.nominal_xml_path), env.clip.snapshot(), rig=rig)
    estimate = getattr(controller, "get_state_estimate", None)
    errors = _EstimateErrors()
    samples, times = [], []
    stop_ms = env.total_ms
    if frame_limit < env.num_frames:
        stop_ms = env.pre_ms + frame_limit * FRAME_MS
    while env.cur_ms < stop_ms:
        obs = env.observe()
        start = perf_counter_ns()
        cmd = controller.step(obs)
        times.append((perf_counter_ns() - start) / 1000.0)
        if callable(estimate):
            # Compare at the sensor timestamp, before applying the command.
            errors.sample(estimate(), env.data)
        truth = env.step(cmd)
        truth["control_frame_idx"] = obs.frame_idx
        truth["step_time_us"] = times[-1]
        samples.append(truth)
        if truth["fail_reason"] is not None:
            break

    all_times.extend(times)
    last = samples[-1]
    reason = last["fail_reason"]
    fail_phase = last["phase"] if reason else None
    fail_frame = last["control_frame_idx"] if fail_phase == "POLICY" else None
    policy = [s for s in samples if s["phase"] == "POLICY"]
    segments, failed = _segments(clip, policy, fail_frame)
    peak_v = max(samples, key=lambda s: s["max_vfrac"])
    peaks = np.maximum.reduce([s["torque_peaks"] for s in samples])
    nominal = name == "nominal"
    report = {
        "condition": name,
        "perturb": asdict(perturb),
        "place_dz": env.place_dz,
        "steps": len(samples),
        "elapsed_s": last["t_s"],
        "completed": env.done and reason is None,
        "completion_frac": env.cur_ms / env.total_ms,
        "truncated": not env.done and reason is None,
        "fail_frame": fail_frame,
        "fail_phase": fail_phase,
        "fail_t_s": last["t_s"] if reason else None,
        "fail_reason": reason,
        "fail_segment": failed,
        "step_time_us_p95": float(np.percentile(times, 95)),
        "state_est_err": errors.report(),
        "cop_margin_min_m": min(
            (s["cop_margin_m"] for s in samples if s["cop_margin_m"] is not None),
            default=None,
        ),
        "torque_peaks": dict(zip(G1_JOINT_NAMES, peaks.tolist(), strict=True)),
        "torque_ratio_max": max(s["torque_ratio_max"] for s in samples),
        "waist_coupling_max": max(s["waist_coupling_val"] for s in samples),
        "max_vfrac": peak_v["max_vfrac"],
        "max_vfrac_joint": peak_v["max_vfrac_joint"],
        "min_pelvis_z_m": float(min(s["pelvis_pos"][2] for s in samples)),
        **_tracking(samples),
        "segments": segments,
        "top_tilt_frames": _top_frames(policy, segments, "tilt_err_deg"),
        "top_root_xy_frames": _top_frames(policy, segments, "root_xy_err_m"),
        "top_wrist_frames": _top_frames(policy, segments, "wrist_py_abs_max"),
    }
    if include_telemetry:
        report["telemetry"] = _telemetry_columns(samples)
    if name == "lifecycle":
        pre = [s for s in samples if s["phase"] == "STANDBY_PRE"]
        post = [s for s in samples if s["phase"] == "STANDBY_POST"]
        report.update(
            standby_pre_s=env.pre_ms / 1000,
            standby_post_s=env.post_ms / 1000,
            standby_pre=_standby(pre, pre=True),
            policy={"steps": len(policy), **_tracking(policy)},
            standby_post=_standby(post),
        )
        report["components"] = _score_d(report)
        report["max_score"] = 10.0
    else:
        report["components"] = _score_episode(report, nominal)
        report["max_score"] = 35.0 if nominal else 4.5
    report["score"] = sum(report["components"].values())
    return report


def _real_robot_gates(results, p95, sloc, smoke_test):
    gates = dict.fromkeys(
        (
            "all_12_completed",
            "wrist_py_ok",
            "waist_roll_ok",
            "hand_self_col_ok",
            "standby_ok",
            "latency_ok",
        ),
        False,
    )
    stages = ("stageA", "stageB", "stageD")
    if (
        smoke_test
        or not all(k in results for k in stages)
        or results["stageA"].get("gate_only")
    ):
        return gates
    if any(
        len(results[k]["episodes"]) != count for k, count in zip(stages, (1, 10, 1))
    ):
        return gates
    episodes = [ep for k in stages for ep in results[k]["episodes"]]
    pre = results["stageD"]["episodes"][0]["standby_pre"]
    gates.update(
        all_12_completed=all(
            ep["completed"] and not ep.get("fail_reason") for ep in episodes
        ),
        wrist_py_ok=all(ep["wrist_py_abs_max"] <= 1.50 for ep in episodes),
        waist_roll_ok=all(ep["waist_roll_peak_nm"] <= 38.0 for ep in episodes),
        hand_self_col_ok=all(ep["hand_self_pen_mm_max"] <= 0.5 for ep in episodes),
        standby_ok=all(
            pre[k] is not None and pre[k] < limit
            for k, limit in (
                ("xy_drift_max_m", 0.08),
                ("max_tilt_err_deg", 6.0),
                ("leg_max_dq_after_2s", 0.8),
            )
        ),
        latency_ok=p95 <= (500.0 if sloc is not None else 2000.0),
    )
    return gates


def _stages(stages):
    if isinstance(stages, str):
        stages = stages.split(",")
    selected = {s.strip().upper() for s in stages}
    if not selected or not selected.issubset({"A", "B", "D", "C"}):
        raise ValueError("choose at least one stage from A,B,D,C")
    return selected


def evaluate_controller(
    controller: MimicController,
    *,
    stages=("A", "B", "D", "C"),
    rig="inspire_no_boom",
    max_frames: int | None = None,
    standby_pre_s: float = 60.0,
    standby_post_s: float = 15.0,
    sloc: int | None = None,
    policy_label="<controller>",
    anti_cheat_result=None,
    include_telemetry: bool = False,
) -> dict:
    """Run the common rubric. Trusted baselines without source receive no SLOC credit."""
    start = perf_counter()
    selected = _stages(stages)
    if max_frames is not None and (type(max_frames) is not int or max_frames < 1):
        raise ValueError("max_frames must be a positive integer")
    clip = load_dance_clip()
    frames = len(clip["joint_pos"])
    if frames != 958 or str(clip["name"]) != "combo_c2_shanshenbu_langzi":
        raise ValueError("unexpected G2 benchmark clip")
    limit = min(max_frames or frames, frames)
    results, times = {}, []
    scores = {"stageA": 0.0, "stageB": 0.0, "stageD": 0.0, "stageC": 0.0}
    smoke_test = limit < frames or (
        "D" in selected and (standby_pre_s != 60.0 or standby_post_s != 15.0)
    )
    completed = False
    if selected & {"A", "C"}:
        nominal = _episode(
            controller,
            rig,
            clip,
            "nominal",
            G2PerturbConfig(),
            limit,
            times,
            include_telemetry,
        )
        completed = nominal["completed"]
        if "A" in selected:
            scores["stageA"] = nominal["score"]
        results["stageA"] = {
            "score": scores["stageA"],
            "max_score": 35.0,
            "completed": completed,
            "gate_only": "A" not in selected,
            "episodes": [nominal],
        }
    if "B" in selected:
        episodes = [
            _episode(
                controller, rig, clip, name, config, limit, times, include_telemetry
            )
            for name, config in STAGE_B_GRID
        ]
        scores["stageB"] = sum(ep["score"] for ep in episodes)
        results["stageB"] = {
            "score": scores["stageB"],
            "max_score": 45.0,
            "episodes": episodes,
        }
    if "D" in selected:
        lifecycle = _episode(
            controller,
            rig,
            clip,
            "lifecycle",
            STAGE_D_PERTURB,
            limit,
            times,
            include_telemetry,
            standby_pre_s=standby_pre_s,
            standby_post_s=standby_post_s,
        )
        scores["stageD"] = lifecycle["score"]
        results["stageD"] = {
            "score": lifecycle["score"],
            "max_score": 10.0,
            "completed": lifecycle["completed"],
            "episodes": [lifecycle],
        }
    p95 = float(np.percentile(times, 95))
    if "C" in selected:
        parts = _score_c(completed, p95, sloc)
        scores["stageC"] = sum(parts.values())
        results["stageC"] = {
            "score": scores["stageC"],
            "max_score": 10.0,
            "stage_a_completed": completed,
            "components": parts,
        }

    gates = _real_robot_gates(results, p95, sloc, smoke_test)
    check = (
        asdict(anti_cheat_result)
        if isinstance(anti_cheat_result, ValidationResult)
        else anti_cheat_result
    )
    return {
        "total_score": sum(scores.values()),
        "stage_scores": scores,
        "stage_a_completed": completed,
        "rig": rig,
        "clip_name": str(clip["name"]),
        "clip_frames": frames,
        "clip_duration_s": frames / CLIP_FPS,
        "max_frames": limit,
        "smoke_test": smoke_test,
        "real_robot_ready": not smoke_test and all(gates.values()),
        "real_robot_gates": gates,
        "policy_path": str(policy_label),
        "anti_cheat": check,
        "sloc": sloc,
        "step_time_us_p95": p95,
        "wall_time_s": perf_counter() - start,
        "stages": results,
    }


def evaluate_policy(
    policy_path: str | Path,
    *,
    stages=("A", "B", "D", "C"),
    rig="inspire_no_boom",
    max_frames=None,
    standby_pre_s: float = 60.0,
    standby_post_s: float = 15.0,
    include_telemetry: bool = False,
) -> dict:
    """Validate a single source file before instantiating and scoring its controller."""
    start = perf_counter()
    controller, check = load_verified_policy(policy_path)
    report = evaluate_controller(
        controller,
        stages=stages,
        rig=rig,
        max_frames=max_frames,
        standby_pre_s=standby_pre_s,
        standby_post_s=standby_post_s,
        sloc=check.sloc,
        policy_label=policy_path,
        anti_cheat_result=check,
        include_telemetry=include_telemetry,
    )
    report["wall_time_s"] = perf_counter() - start
    return report


def _diagnostic_json(report, indent=2):
    """Indent the hierarchy, keeping each repeated record on one line."""

    def encode(obj, level):
        if isinstance(obj, list) and obj:
            start, end = "[", "]"
            parts = (encode(v, level + 1) for v in obj)
        elif isinstance(obj, dict) and any(
            isinstance(v, (dict, list)) for v in obj.values()
        ):
            start, end = "{", "}"
            parts = (f"{json.dumps(k)}: {encode(v, level + 1)}" for k, v in obj.items())
        else:
            # Only round the displayed segment, frame and joint rows. Scoring,
            # episode aggregates and the Python API retain full precision.
            if isinstance(obj, dict) and obj.keys() & {
                "start_frame",
                "frame_idx",
                G1_JOINT_NAMES[0],
            }:
                obj = {
                    k: float(f"{v:.7g}") if isinstance(v, float) else v
                    for k, v in obj.items()
                }
            return json.dumps(obj, allow_nan=False, separators=(",", ":"))
        pad = " " * (indent * level)
        lines = ",\n".join(pad + " " * indent + part for part in parts)
        return start + "\n" + lines + "\n" + pad + end

    return encode(report, 0)


def output_report(report: dict, out: Path | None):
    """Write diagnostic detail to disk and keep the CLI summary short."""
    if out:
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("w", encoding="utf-8") as f:
            episodes = (
                ep
                for stage in report["stages"].values()
                for ep in stage.get("episodes", [])
            )
            if any("telemetry" in ep for ep in episodes):
                # Stream the opt-in arrays instead of constructing a huge string.
                json.dump(report, f, allow_nan=False, separators=(",", ":"))
            else:
                f.write(_diagnostic_json(report, indent=2))
            f.write("\n")
        report = {key: value for key, value in report.items() if key != "stages"}
    print(json.dumps(report, allow_nan=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--policy", required=True, type=Path)
    parser.add_argument("--stages", default="A,B,D,C")
    parser.add_argument("--rig", choices=RIGS, default="inspire_no_boom")
    parser.add_argument("--max-frames", type=int, help="truncate for smoke tests only")
    parser.add_argument(
        "--standby-pre-s", type=float, default=60.0, help="Stage D smoke override"
    )
    parser.add_argument(
        "--standby-post-s", type=float, default=15.0, help="Stage D smoke override"
    )
    parser.add_argument(
        "--include-telemetry", action="store_true", help="include raw 250 Hz samples"
    )
    parser.add_argument("--out", type=Path, help="write diagnostic JSON to this file")
    args = parser.parse_args()
    if args.max_frames is not None and args.max_frames < 1:
        parser.error("--max-frames must be positive")
    try:
        selected = _stages(args.stages)
    except ValueError as exc:
        parser.error(str(exc))
    report = evaluate_policy(
        args.policy,
        stages=selected,
        rig=args.rig,
        max_frames=args.max_frames,
        standby_pre_s=args.standby_pre_s,
        standby_post_s=args.standby_post_s,
        include_telemetry=args.include_telemetry,
    )
    output_report(report, args.out)


if __name__ == "__main__":
    main()
