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

_ARTIFACT_BODY_SHA256 = "5179d7f162baaf01d1ba17b25dab71e4227a51e5f268e161fc3a0655f709ae15"

PROVENANCE_MANIFEST: dict[str, Any] = json.loads(
    r"""{
  "action_dim": 2,
  "active_deltas": [
    {
      "ast_nodes": 123,
      "cyclomatic_complexity": 3,
      "delta_id": "delta_0000",
      "fn_name": "delta",
      "sha256": "5ea414c768d535619bebcf35611a837160a1001ef40c1b2482b6cc63eb672348",
      "step": 0,
      "weight": 0.5625
    },
    {
      "ast_nodes": 129,
      "cyclomatic_complexity": 6,
      "delta_id": "candidate_0001",
      "fn_name": "delta",
      "sha256": "bfbe88aea346380bff4b7335705ec52253e3d931d41aa480af4bbe0eaed7b8ba",
      "step": 1,
      "weight": 0.75
    }
  ],
  "anchor_fn_name": "anchor_h0",
  "anchor_sha256": "24bfce818d3ce155e93d15f5013aa5191c9a318f8c6affd78f61b1be8cf8ce68",
  "contract": {
    "action_dim": 2,
    "action_high": 1.0,
    "action_low": -1.0,
    "description": "Planar 2D momentum navigation around a central hazard to a goal with normalized step clock, testing closed-loop feedback against 25% sticky actions and OOD starts.",
    "descriptor_dim": 8,
    "name": "sticky_navigation",
    "obs_dim": 8,
    "output_mode": "continuous"
  },
  "decay_lambda": 0.75,
  "dynamic_routing": false,
  "generator": "loopback-hl",
  "latest_audit": null,
  "ledger_genesis_hash": "80d7e62bd4b172b5b44760ac9bb06a69ffb437f376b5da6e9f9d71897110ce4d",
  "ledger_head_hash": "77c4ff69f65ea927af12fc3185a14ce3c8b3eaae9565ea4d71658e31562455fd",
  "license": "MIT",
  "loopback_config": {
    "block_size_k": 1,
    "decay_lambda": 0.75,
    "max_active_deltas": 8,
    "max_total_complexity": 64,
    "reader_temperature": 1.0,
    "rms_eps": 1e-06
  },
  "obs_dim": 8,
  "output_mode": "continuous",
  "query": null,
  "target": "python",
  "task_name": "sticky_navigation",
  "version": "1.1.0"
}"""
)

OBS_DIM: int = 8
ACTION_DIM: int = 2
OUTPUT_MODE: str = 'continuous'
ACTION_LOW: float = -1.0
ACTION_HIGH: float = 1.0
DYNAMIC_ROUTING: bool = False
_ROUTING_TABLE: dict[str, Any] | None = None

_GOLDEN_PROBES: list[list[float]] = [[0.24448285240741818, -0.30954528352836297, -0.02382852575074651, -0.072324974912111, 0.5355171475925818, 0.30954528352836297, 0.618544176207609, 0.0], [0.8108329736733655, 0.11407903505950284, 0.08513957671043179, -0.05900618217632177, -0.03083297367336546, -0.11407903505950284, 0.11817232546433927, 0.25], [0.8697851779409951, -0.10005844734603742, 0.12243386555860056, 0.0014060567452170714, -0.08978517794099505, 0.10005844734603742, 0.13443612261291935, 0.5], [1.2008756645205034, -0.3069650449886687, 0.03551069900259948, -0.07484809759126783, -0.42087566452050346, 0.3069650449886687, 0.5209259677060367, 0.75]]
_GOLDEN_RAWS: list[list[float]] = [[1.1715574855971256, 1.0002068381710512], [-0.3405528039831079, 0.4138556729486702], [0.15272930034273752, 0.263733728838203], [0.3911304298455584, 0.26499030855352984]]
_GOLDEN_ACTIONS: list[Any] = [[1.0, 1.0], [-0.3405528039831079, 0.4138556729486702], [0.15272930034273752, 0.263733728838203], [0.3911304298455584, 0.26499030855352984]]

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
        return [0.35 * obs[0] - 2.0 * obs[2], 0.35 * obs[1] - 2.0 * obs[3]]
    return anchor_h0

def _build_delta_0000() -> Any:
    def delta(obs):
        dxg = obs[0]
        dyg = obs[1]
        vx = obs[2]
        vy = obs[3]
        hx = obs[4]
        hy = obs[5]
        side = 1.0 if hy >= 0.0 else -1.0
        ty = 0.48 * side if hx < 0.16 else 0.0
        ey = ty - hy
        return [0.65 * dxg - 2.4 * vx, 1.15 * ey - 0.35 * dyg - 2.2 * vy]
    return delta

_DELTA_FN_0000 = _build_delta_0000()

def _build_delta_0001() -> Any:
    def delta(obs):
        tau = obs[7]
        cx = -0.466667 * obs[0] + 2.666667 * obs[2]
        cy = -0.466667 * obs[1] + 2.666667 * obs[3]
        ux = 1.40 if tau < 0.25 else (-0.6961 if tau < 0.46875 else 0.0)
        if tau < 0.09375:
            uy = 1.40
        elif tau < 0.25:
            uy = -1.40
        elif tau < 0.3125:
            uy = 0.80
        else:
            uy = 0.0
        return [cx + ux, cy + uy]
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
