"""Check all browser runs and summarize independent end states and drift."""
import argparse
import json
from pathlib import Path
import numpy as np


def load(folder, name):
    return json.loads((folder / (name + ".json")).read_text())


def first(values, threshold):
    indices = np.flatnonzero(values > threshold)
    return int(indices[0] + 1) if indices.size else None


def state(folder, name, width, ticks):
    a = np.fromfile(folder / (name + ".f64"), dtype="<f8").reshape(-1, width)
    assert len(a) == ticks and np.isfinite(a).all(), name
    return a[:, :88]


def divergence(left, right):
    delta = np.abs(left - right)
    return {
        "any_1e-11": first(delta.max(axis=1), 1e-11),
        "ctrl_1e-11": first(delta[:, 61:85].max(axis=1), 1e-11),
        "x_1mm": first(delta[:, 0], 1e-3),
        "x_10mm": first(delta[:, 0], 1e-2),
        "x_100mm": first(delta[:, 0], 1e-1),
        "max_abs_x_m": float(delta[:, 0].max()),
    }


def outcome(r):
    return {k: r[k] for k in (
        "x", "y", "yaw", "loss", "peak_tilt_cost", "rest_cost",
        "mean_tool_error", "wheel_z", "hold", "guard")}


parser = argparse.ArgumentParser()
parser.add_argument("chrome", type=Path)
parser.add_argument("screen", type=Path)
parser.add_argument("mac", type=Path)
parser.add_argument("linux", type=Path)
parser.add_argument("--stairs-only", action="store_true",
                    help="Limit the Linux comparison to all six stair runs")
parser.add_argument("--out", default=Path(__file__).with_name("verification.json"), type=Path)
args = parser.parse_args()
browser = load(args.chrome, "plain")
cases = browser.pop("compared")
screen = {f"{name}-{version}": (int(ticks), events)
          for name, version, _, ticks, events in load(args.screen, "ui-all")}
assert len(cases) == len(screen) == 26
site = Path(__file__).resolve().parents[2] / "docs/lab/s10piper"
manifest = load(site, "manifest")
report = dict(commit=manifest["commit"], package_sha256=manifest["sha256"],
              browser=browser, mac=load(args.mac, "environment"),
              linux_x86_emulated=load(args.linux, "environment"), runs={})
report["browser"]["mujoco"] = "3.16.0"
for name, ticks, values in cases:
    b = load(args.chrome, name)
    assert values == 88 * ticks and b["ticks"] == ticks
    assert screen[name] == (ticks, b["events"])
    assert b["edges"]["rollout.run › World.step › mj.mj_step"] == ticks
    br = state(args.chrome, name, 88, ticks)
    mac = state(args.mac, name, 94, ticks)
    r = dict(ticks=ticks, browser_events=b["events"],
             exact_values_against_pristine=values, browser=outcome(b),
             mac=outcome(load(args.mac, name)), browser_vs_mac=divergence(br, mac))
    if not args.stairs_only or b["lesson"] in ("ascent", "descent"):
        lin = state(args.linux, name, 94, ticks)
        r.update(linux_x86_emulated=outcome(load(args.linux, name)),
                 browser_vs_linux=divergence(br, lin), mac_vs_linux=divergence(mac, lin))
    report["runs"][name] = r
counts = {k: sum(k in r for r in report["runs"].values())
          for k in ("browser", "mac", "linux_x86_emulated")}
counts.update(ticks=sum(t for _, t, _ in cases), exact_values=sum(v for _, _, v in cases))
assert counts["ticks"] == 39200 and counts["exact_values"] == 3449600
report["counts"] = counts
args.out.write_text(json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2) + "\n")
print(counts)
