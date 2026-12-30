#!/usr/bin/env python3
"""Standalone zero-token policy compiled by loopback-hl 1.1.0 (stdlib only)."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from math import (
    acos,
    asin,
    atan,
    atan2,
    ceil,
    copysign,
    cos,
    cosh,
    degrees,
    e,
    exp,
    fabs,
    floor,
    hypot,
    isfinite,
    isinf,
    isnan,
    log,
    log2,
    log10,
    log1p,
    pi,
    radians,
    sin,
    sinh,
    sqrt,
    tan,
    tanh,
    tau,
    trunc,
)
from pathlib import Path
from typing import Any

_ARTIFACT_BODY_SHA256 = "b84c67824798d91d3769ecc23e28694acd6a28200a88b6eec1c20287994fd059"

PROVENANCE_MANIFEST: dict[str, Any] = json.loads(
    r"""{
  "action_dim": 2,
  "active_deltas": [
    {
      "ast_nodes": 167,
      "cyclomatic_complexity": 1,
      "delta_id": "delta_0000",
      "fn_name": "delta",
      "sha256": "f3f835abd724534bc986ed0f846f40aa93aefa51cf5b673434ff7c2a6b6408f9",
      "step": 0,
      "weight": 0.5625
    },
    {
      "ast_nodes": 167,
      "cyclomatic_complexity": 1,
      "delta_id": "delta_0001",
      "fn_name": "delta",
      "sha256": "f3f835abd724534bc986ed0f846f40aa93aefa51cf5b673434ff7c2a6b6408f9",
      "step": 1,
      "weight": 0.75
    }
  ],
  "anchor_fn_name": "anchor_h0",
  "anchor_sha256": "92ee833e5f4249e5115b3b326c00cb21e674637b691ee09fb4289cb95427b960",
  "contract": {
    "action_dim": 2,
    "action_high": 1.0,
    "action_low": -1.0,
    "description": "Complex 10-D nonlinear 2D precision rocket lander with wind shear, mid-descent engine degradation, 25% sticky thrusters, and a quantized radar rounding cliff.",
    "descriptor_dim": 8,
    "name": "sensor_fusion_lander",
    "obs_dim": 10,
    "output_mode": "continuous"
  },
  "decay_lambda": 0.75,
  "dynamic_routing": true,
  "generator": "loopback-hl",
  "latest_audit": null,
  "ledger_genesis_hash": "64229425c400c1ffae84c217519fec61fcaf282d3b3743523f2554a267aa3af9",
  "ledger_head_hash": "fcdb745ced1aa96702e7496d21f8ffb6f2a6d3419d259e5819d4315854f17e13",
  "license": "MIT",
  "loopback_config": {
    "block_size_k": 1,
    "decay_lambda": 0.75,
    "max_active_deltas": 8,
    "max_total_complexity": 64,
    "reader_temperature": 1.0,
    "rms_eps": 1e-06
  },
  "obs_dim": 10,
  "output_mode": "continuous",
  "query": null,
  "target": "python",
  "task_name": "sensor_fusion_lander",
  "version": "1.1.0"
}"""
)

OBS_DIM: int = 10
ACTION_DIM: int = 2
OUTPUT_MODE: str = 'continuous'
ACTION_LOW: float = -1.0
ACTION_HIGH: float = 1.0
DYNAMIC_ROUTING: bool = True
_ROUTING_TABLE: dict[str, Any] | None = {'descriptor_dim': 8, 'budget_b_s': 1.3125, 'reader_temperature': 1.0, 'log_priors': [-0.5753641449035618, -0.2876820724517809], 'norm_keys': [[0.8752139072242661, 1.1426411300379054, 0.895636325012803, 1.0520996849211, 1.5681363741942085, 0.16777706518661423, 0.8868950815401264, 0.8634160665207821], [0.8752139072242661, 1.1426411300379054, 0.895636325012803, 1.0520996849211, 1.5681363741942085, 0.16777706518661423, 0.8868950815401264, 0.8634160665207821]]}

_GOLDEN_PROBES: list[list[float]] = [[0.180808, 0.391663, 0.495052, 0.462606, 0.303227, 0.060647, -0.198574, -0.403309, -0.497381, -0.45498], [0.337144, 0.47755, 0.486924, 0.362692, 0.138943, -0.12293, -0.351073, -0.482887, -0.482203, -0.349209], [0.447849, 0.498803, 0.412892, 0.21369, -0.044146, -0.289869, -0.456056, -0.497108, -0.40176, -0.196175], [0.49794, 0.452545, 0.282978, 0.035766, -0.22126, -0.417576, -0.499314, -0.444048, -0.266941, -0.01659]]
_GOLDEN_RAWS: list[list[float]] = [[1.7368891129807684, -1.7333662275000001], [1.6176608961538461, -0.2945933006249997], [1.7511477908653843, 1.1840550875000002], [2.1192861466346153, 2.50244427875]]
_GOLDEN_ACTIONS: list[Any] = [[1.0, -1.0], [1.0, -0.2945933006249997], [1.0, 1.0], [1.0, 1.0]]

_MAX_RANGE_LEN: int = 10_000
_MAX_POW_EXP: float = 64.0
_ORIG_RANGE = range
_ORIG_POW = pow


def _safe_range(*args: int) -> range:
    for val in args:
        if isinstance(val, bool) or not isinstance(val, int):
            raise TypeError("range() arguments must be integers")
    rng = _ORIG_RANGE(*args)
    if len(rng) > _MAX_RANGE_LEN:
        raise ValueError("range() exceeds maximum compiled policy length")
    return rng


def _safe_pow(base: float, exponent: float) -> float:
    if isinstance(base, bool) or isinstance(exponent, bool):
        raise TypeError("pow() does not accept booleans")
    b_val = float(base)
    e_val = float(exponent)
    if not (math.isfinite(b_val) and math.isfinite(e_val)):
        raise ValueError("pow() requires finite arguments")
    if abs(e_val) > _MAX_POW_EXP:
        raise ValueError("pow() exponent exceeds compiled policy cap")
    out = float(_ORIG_POW(b_val, e_val))
    if not math.isfinite(out):
        raise ValueError("pow() produced non-finite result")
    return out


range = _safe_range  # noqa: A001
pow = _safe_pow  # noqa: A001


def _validate_obs(obs: Any) -> tuple[float, ...]:
    if isinstance(obs, (str, bytes, bytearray)) or not isinstance(obs, (list, tuple)):
        raise TypeError(f"obs must be a list or tuple of floats, got {type(obs).__name__}")
    if len(obs) != OBS_DIM:
        raise ValueError(f"Expected obs_dim={OBS_DIM}, got {len(obs)}")
    cleaned: list[float] = []
    for idx, item in enumerate(obs):
        if isinstance(item, bool) or not isinstance(item, (int, float)):
            raise TypeError(f"obs[{idx}] must be a real number")
        val = float(item)
        if not math.isfinite(val):
            raise ValueError(f"obs[{idx}] must be finite, got {val}")
        cleaned.append(0.0 if val == 0.0 else val)
    return tuple(cleaned)


def _normalize_vec(raw: Any, expected_dim: int) -> list[float]:
    if isinstance(raw, (str, bytes, bytearray)) or not isinstance(raw, (list, tuple)):
        raise TypeError("Policy function must return a list or tuple of floats")
    vec: list[float] = []
    for item in raw:
        if isinstance(item, bool) or not isinstance(item, (int, float)):
            raise TypeError("Policy output elements must be real numbers")
        val = float(item)
        if not math.isfinite(val):
            raise ValueError("Policy output elements must be finite")
        vec.append(0.0 if val == 0.0 else val)
    if len(vec) != expected_dim:
        if vec and all(v == 0.0 for v in vec):
            return [0.0] * expected_dim
        raise ValueError(f"Expected action_dim={expected_dim}, got {len(vec)}")
    return vec


def _build_anchor_h0() -> Any:
    def anchor_h0(obs):
        throttle = 0.35 - 0.60 * obs[3] - 0.10 * obs[1]
        torque = -0.35 * obs[4] - 0.25 * obs[5]
        return [throttle, torque]
    return anchor_h0

def _build_delta_0000() -> Any:
    def delta(obs):
        x, y, vx, vy, th, om, w, px, h, t = obs
        des_y = max(0.0, 0.95 * (1.0 - t))
        des_th = max(-0.45, min(0.45, -0.55 * x - 1.15 * vx - 2.0 * w))
        thr = (0.45 - 1.4 * (y - des_y) - 2.1 * vy) / max(0.65, h)
        trq = 2.2 * (des_th - th) - 1.4 * om
        return [thr - (0.35 - 0.60 * vy - 0.10 * y), trq - (-0.35 * th - 0.25 * om)]
    return delta

_DELTA_FN_0000 = _build_delta_0000()

def _build_delta_0001() -> Any:
    def delta(obs):
        x, y, vx, vy, th, om, w, px, h, t = obs
        des_y = max(0.0, 0.95 * (1.0 - t))
        des_th = max(-0.45, min(0.45, -0.55 * x - 1.15 * vx - 2.0 * w))
        thr = (0.45 - 1.4 * (y - des_y) - 2.1 * vy) / max(0.65, h)
        trq = 2.2 * (des_th - th) - 1.4 * om
        return [thr - (0.35 - 0.60 * vy - 0.10 * y), trq - (-0.35 * th - 0.25 * om)]
    return delta

_DELTA_FN_0001 = _build_delta_0001()

anchor_h0 = _build_anchor_h0()

_ACTIVE_DELTAS: tuple[tuple[Any, float], ...] = (
    (_DELTA_FN_0000, 0.5625),
    (_DELTA_FN_0001, 0.75),
)



def _compute_dynamic_weights(obs_tuple: tuple[float, ...]) -> list[float]:
    table = _ROUTING_TABLE
    if table is None or not _ACTIVE_DELTAS:
        return []
    desc_dim = int(table["descriptor_dim"])
    q_vec = [
        math.tanh(math.fsum(obs_tuple[i] for i in _ORIG_RANGE(slot, len(obs_tuple), desc_dim)))
        for slot in _ORIG_RANGE(desc_dim)
    ]
    q_vec = [0.0 if v == 0.0 else v for v in q_vec]
    q_max = max(abs(v) for v in q_vec)
    sqrt_d = math.sqrt(float(desc_dim))
    tau = float(table["reader_temperature"])
    log_priors: list[float] = table["log_priors"]
    norm_keys: list[list[float]] = table["norm_keys"]
    logits: list[float] = []
    for idx in _ORIG_RANGE(len(_ACTIVE_DELTAS)):
        if q_max == 0.0:
            z_val = 0.0
        else:
            k_vec = norm_keys[idx]
            unit_dot = (
                math.fsum((q_vec[s] / q_max) * k_vec[s] for s in _ORIG_RANGE(desc_dim)) / sqrt_d
            )
            z_val = 0.0 if unit_dot == 0.0 else (unit_dot * q_max) / tau
        logits.append(z_val + log_priors[idx])
    max_logit = max(logits)
    exps = [math.exp(lv - max_logit) for lv in logits]
    denom = math.fsum(exps)
    budget_bs = float(table["budget_b_s"])
    return [budget_bs * (ev / denom) for ev in exps]


def predict_raw(obs: list[float] | tuple[float, ...]) -> tuple[float, ...]:
    """Compute composed Loopback raw output h_0(x) + sum_i c_i(x) * delta_i(x)."""
    obs_tuple = _validate_obs(obs)
    base = _normalize_vec(anchor_h0(obs_tuple), ACTION_DIM)
    if not _ACTIVE_DELTAS:
        return tuple(base)
    if DYNAMIC_ROUTING and _ROUTING_TABLE is not None:
        dyn_w = _compute_dynamic_weights(obs_tuple)
        weighted = [
            (_normalize_vec(fn(obs_tuple), ACTION_DIM), dyn_w[i])
            for i, (fn, _sw) in enumerate(_ACTIVE_DELTAS)
        ]
    else:
        weighted = [(_normalize_vec(fn(obs_tuple), ACTION_DIM), w) for fn, w in _ACTIVE_DELTAS]
    out: list[float] = []
    for coord in _ORIG_RANGE(ACTION_DIM):
        terms = [base[coord]]
        for dvec, weight in weighted:
            prod = weight * dvec[coord]
            if not math.isfinite(prod):
                raise ValueError("Non-finite weighted delta contribution")
            terms.append(prod)
        total = math.fsum(terms)
        if not math.isfinite(total):
            raise ValueError("Non-finite composed raw output")
        out.append(0.0 if total == 0.0 else total)
    return tuple(out)


def act(obs: list[float] | tuple[float, ...]) -> int | tuple[float, ...]:
    """Project raw policy output into a clamped continuous tuple or discrete action int."""
    raw = predict_raw(obs)
    if OUTPUT_MODE == "continuous":
        clamped: list[float] = []
        for val in raw:
            bounded = min(max(val, ACTION_LOW), ACTION_HIGH)
            clamped.append(0.0 if bounded == 0.0 else bounded)
        return tuple(clamped)
    best_idx = 0
    best_val = raw[0]
    for idx in _ORIG_RANGE(1, ACTION_DIM):
        if raw[idx] > best_val:
            best_val = raw[idx]
            best_idx = idx
    return best_idx


def _verify_file_integrity() -> bool:
    file_path = globals().get("__file__")
    if not isinstance(file_path, str) or not file_path:
        return True
    p = Path(file_path)
    if not p.is_file():
        return True
    text = p.read_text(encoding="utf-8")
    marker = f'_ARTIFACT_BODY_SHA256 = "{_ARTIFACT_BODY_SHA256}"'
    if marker not in text:
        return False
    canonical = text.replace(marker, '_ARTIFACT_BODY_SHA256 = "0000000000000000000000000000000000000000000000000000000000000000"', 1)
    digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return digest == _ARTIFACT_BODY_SHA256


def self_test() -> bool:
    """Verify file integrity and golden outputs embedded at compile time."""
    if not _verify_file_integrity():
        return False
    if not isinstance(PROVENANCE_MANIFEST, dict):
        return False
    for probe, exp_raw, exp_act in zip(_GOLDEN_PROBES, _GOLDEN_RAWS, _GOLDEN_ACTIONS):
        got_raw = predict_raw(probe)
        if len(got_raw) != len(exp_raw):
            return False
        for g_val, e_val in zip(got_raw, exp_raw):
            if not math.isfinite(g_val) or abs(g_val - e_val) > 1e-9:
                return False
        got_act = act(probe)
        if isinstance(exp_act, int):
            if got_act != exp_act:
                return False
        else:
            if not isinstance(got_act, tuple) or len(got_act) != len(exp_act):
                return False
            for ga_val, ea_val in zip(got_act, exp_act):
                if abs(ga_val - ea_val) > 1e-9:
                    return False
    return True


def _reject_nonfinite_json(token: str) -> Any:
    raise ValueError(f"Non-finite JSON constant rejected: {token}")


def _cli_main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Standalone compiled loopback-hl policy artifact."
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run embedded provenance and golden-output self-test.",
    )
    parser.add_argument(
        "--predict",
        type=str,
        default=None,
        help="JSON observation vector, e.g. '[0.1, -0.2, ...]'.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit machine-readable RFC 8259 JSON.",
    )
    args = parser.parse_args(argv)

    if args.self_test:
        ok = False
        try:
            ok = self_test()
        except Exception as exc:
            if args.json:
                print(
                    json.dumps({"ok": False, "passed": False, "error": str(exc)}),
                    flush=True,
                )
            else:
                print(f"SELF-TEST FAILED: {exc}", file=sys.stderr)
            return 1
        if args.json:
            print(
                json.dumps(
                    {
                        "ok": ok,
                        "passed": ok,
                        "task_name": PROVENANCE_MANIFEST.get("task_name"),
                        "active_deltas": len(_ACTIVE_DELTAS),
                        "sha256": _ARTIFACT_BODY_SHA256,
                    },
                    allow_nan=False,
                ),
                flush=True,
            )
        elif ok:
            print("SELF-TEST PASSED")
        else:
            print("SELF-TEST FAILED: file integrity or golden output mismatch", file=sys.stderr)
        return 0 if ok else 1

    if args.predict is not None:
        try:
            parsed_obs = json.loads(args.predict, parse_constant=_reject_nonfinite_json)
            raw_vec = predict_raw(parsed_obs)
            action_out = act(parsed_obs)
        except Exception as exc:
            print(f"Prediction error: {exc}", file=sys.stderr)
            return 2
        payload = {
            "raw": list(raw_vec),
            "action": action_out if isinstance(action_out, int) else list(action_out),
        }
        print(json.dumps(payload, allow_nan=False), flush=True)
        return 0

    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(_cli_main())
