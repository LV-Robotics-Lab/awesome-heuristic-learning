"""Host-side setup and judging for zLLM Gait. Python runs in a separate worker.

The solver and firmware do not receive scores or trial records. The only
simulation history retained here is generated during the current invocation.
"""
import ast
import json
import sys
import tomllib
import types
from pathlib import Path

import numpy as np


def source_module(name, path, keep=None, context=None):
    """Load original definitions with imports limited to the modules we use."""
    tree = ast.parse(path.read_text(), filename=str(path))
    if keep:
        tree.body = [n for n in tree.body if keep(n)]
    mod = types.ModuleType(name)
    mod.__file__ = str(path)
    mod.__dict__.update(context or {})
    sys.modules[name] = mod
    exec(compile(tree, str(path), "exec"), mod.__dict__)
    return mod


def install(folder):
    global CONFIG, schedule, GroundLog, load_course, evaluate, root
    root = Path(folder)
    sys.path.insert(0, str(root))
    config = types.ModuleType("build")
    CONFIG = config.CONFIG = tomllib.loads((root / "experiment.toml").read_text())
    sys.modules["build"] = config

    def definitions(*names):
        def use(node):
            return (getattr(node, "name", "") in names
                    or isinstance(node, ast.Assign)
                    and getattr(node.targets[0], "id", "") in names)
        return use

    # Preserve the upstream clock and the unmodified readout/loss schedule.
    # Board, ctypes, GLFW and the OpenGL renderer are not used in this process.
    period = source_module("clock_spec", root/"communication/bridge.py",
                           definitions("PERIOD_NS")).PERIOD_NS
    schedule = source_module(
        "camera_spec", root/"simulation/camera.py",
        definitions("RATES", "READOUT_NS", "schedule"),
        {"np": np, "CONTROL_NS": period},
    ).schedule
    source_module("simulation.sensors", root/"simulation/sensors.py", definitions("DT_NS"))
    contacts = source_module(
        "simulation.contacts", root/"simulation/contacts.py",
        lambda node: not (isinstance(node, ast.Import) and node.names[0].name == "mujoco")
    )
    # np.flatnonzero returns intp. On wasm32 a scalar index multiplied by
    # 500000 ns otherwise wraps after 4,294 substeps. Retain the native 64-bit
    # nanosecond arithmetic in flight_events, without editing the evaluator.
    contacts.DT_NS = np.int64(contacts.DT_NS)
    GroundLog = contacts.GroundLog
    from simulation.terrain import load_course
    from evaluate import evaluate


def start(config):
    global meta, terrain, history
    meta = json.loads(config)
    terrain = load_course(meta["terrain"])
    # Track models add eight sliders for mud and eight independent stones.
    # Their qpos tails go to track_metrics only, never to the controller.
    history = np.empty((meta["frames"], 139 + meta["qpos"]-29), dtype=np.float64)
    return history


def noise():
    # Same independent seed sequence and draw order as Imu, Ranger,
    # LoadCells in simulation/sensors.py. No robot observation is precomputed.
    duration = meta["frames"] * 8 + 64
    seed = meta["seed"]
    gyro = np.random.default_rng(np.random.SeedSequence([seed, 85]))
    bias = gyro.uniform(-1, 1, size=6) * np.repeat([0.001, 0.025], 3)
    mag = np.random.default_rng(np.random.SeedSequence([seed, 11, 73]))
    mag_bias = mag.normal(0, 0.04, 3)
    ray = np.random.default_rng(np.random.SeedSequence([seed, 650, 4]))
    pads = np.random.default_rng([seed, 650, 5])
    n1 = (duration // 2 + 1) * 6
    n2 = n1 + (duration // 40 + 1) * 3
    n3 = n2 + (duration // 40 + 1) * 4
    result = np.empty(14 + n3 + (duration // 4 + 1) * 8, dtype=np.float64)
    data = result[14:]
    data[:n1] = gyro.normal(size=n1)
    data[:n1].reshape(-1, 6)[:] *= np.repeat([0.002, 0.03], 3)
    data[n1:n2].reshape(-1, 3)[:] = mag_bias + mag.normal(0, 0.12, (duration // 40 + 1, 3))
    data[n2:n3] = ray.normal(0.0, 1.5, n3 - n2)
    data[n3:] = pads.normal(0, 0.8, len(data) - n3)
    result[:6] = bias
    result[6:14] = pads.uniform(0.987, 1.013, 8)
    return result


def slots():
    due, ready, lost = schedule(meta["frames"], meta["cameraSeed"], meta["fps"])
    return np.column_stack((due // 4000000, np.where(lost, -1, ready // 4000000))).astype("<i4")


def decode(rows):
    n = len(rows)
    ticks = np.arange(1, n+1, dtype=np.int64) * 4000000
    xs, zs = np.array(meta["points"]).T
    trace = dict(
        time=rows[:, 0], qpos=np.c_[rows[:, 1:30], rows[:, 139:]], qvel=rows[:, 30:33],
        foot_span=rows[:, 33:37].reshape(n, 2, 2), foot_bottom=rows[:, 37:39],
        ground_z=np.interp(rows[:, 1], xs, zs), sample_ns=ticks-4000000, clock_ns=ticks,
    )
    if meta.get('plant', 'electric') == 'electric':
        trace.update(temperature=rows[:, 60:82], current=rows[:, 82:104],
                     energy=rows[:, 104], voltage=rows[:, 105], saturation_s=rows[:, 106])
    if meta["index"] >= 4:
        trace["navigation"] = rows[:, 39:50].astype("<i4")
    if meta["camera"] != "off":
        trace["camera"] = rows[:, 50:60].astype("<i4")
    # The WASM adapter has run the geometric part of GroundLog in lockstep
    # with every mj_step. Use the original finish method for the reductions.
    g = GroundLog.__new__(GroundLog)
    g.count = n * 8
    g.head_force = rows[:, 107:115].ravel()
    g.raw = rows[:, 115:123].astype("u1").ravel()
    g.raw_regions = rows[:, 123:131].astype("u1").ravel()
    g.stats = rows[:, 131:137].reshape(n, 2, 3)
    codes = rows[:, 137:139].astype(np.int64)
    g.sections = (codes[:, :, None] & (1 << np.arange(len(terrain.names)))) != 0
    g.finish(trace)
    return trace


def finish(n):
    calls = {}
    watch = {
        "finish", "flight_events", "evaluate", "evaluate_circuit", "evaluate_route",
        "evaluate_single_cycle", "angles", "evaluate_gait", "load_reference", "criteria",
        "track_metrics", "visual_metrics",
    }

    def profile(frame, event, _):
        if event != "call" or frame.f_code.co_name not in watch:
            return
        code = frame.f_code
        if not code.co_filename.startswith(str(root) + "/"):
            return
        chain = []
        while frame and frame.f_code.co_filename.startswith(str(root) + "/"):
            chain.append(frame.f_code.co_name)
            frame = frame.f_back
        key = (" › ".join(reversed(chain)), str(Path(code.co_filename).relative_to(root)),
               code.co_firstlineno)
        calls[key] = calls.get(key, 0) + 1

    old = sys.getprofile()
    try:
        sys.setprofile(profile)
        trace = decode(history[:n])
        metrics, detail = evaluate(trace, CONFIG["task"], meta["mode"], terrain)
    finally:
        sys.setprofile(old)
    # Omit sampled reference curves and retain the cycle-level decisions.
    result = {"metrics": metrics, "calls": [[*k, v] for k, v in calls.items()]}
    if "cycles" in detail:
        result["cycles"] = detail["cycles"]
    return json.dumps(result, allow_nan=False)


def rhythm(n):
    """Optional, independent diagnostic from reference/smoothness.py."""
    import scipy
    from scipy.signal import butter, filtfilt
    from scipy.spatial.transform import Rotation
    from reference.evaluator import detect_gait_cycles

    if meta["mode"] not in ("walk", "track_walk", "auto", "circuit"):
        raise ValueError("Select a trial with a walking phase")
    scope = dict(np=np, butter=butter, filtfilt=filtfilt, Rotation=Rotation,
                 detect_gait_cycles=detect_gait_cycles)
    # Do not import the process pool, markers or data-extraction tools.
    smooth = source_module(
        "rhythm_spec", root/"reference/smoothness.py",
        lambda node: isinstance(node, ast.FunctionDef) and node.name in
        ("_cycle", "_summary", "walking_metrics"), scope,
    )
    task = CONFIG["task"]
    scale = np.sqrt(task["human_leg_m"] / task["robot_leg_m"])
    trace = decode(history[:n])
    calls = {}

    def profile(frame, event, _):
        if event != "call" or frame.f_code.co_name not in {
            "walking_metrics", "_cycle", "_summary", "detect_gait_cycles",
        }:
            return
        code = frame.f_code
        if not code.co_filename.startswith(str(root)+"/"):
            return
        chain = []
        while frame and frame.f_code.co_filename.startswith(str(root)+"/"):
            chain.append(frame.f_code.co_name)
            frame = frame.f_back
        loc = (" › ".join(reversed(chain)), str(Path(code.co_filename).relative_to(root)),
               code.co_firstlineno)
        calls[loc] = calls.get(loc, 0) + 1

    old = sys.getprofile()
    try:
        sys.setprofile(profile)
        summary = smooth.walking_metrics(
            trace, scale, automatic=meta["mode"] in ("auto", "circuit"))
    finally:
        sys.setprofile(old)
    return json.dumps(dict(summary=summary, scipy=scipy.__version__,
                           calls=[[*k, v] for k, v in calls.items()]), allow_nan=False)
