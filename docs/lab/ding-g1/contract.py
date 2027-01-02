"""Track C policy interface and source rules.

Only sensor samples and pre-recorded motion cross the observation boundary.
The source guard is for benchmark compliance. Hostile Python still requires
process and OS isolation.
"""

from __future__ import annotations

import ast
import builtins
import io
import re
import sys
import tokenize
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType
from typing import Any, Protocol

import numpy as np

NUM_JOINTS = 29
LOOKAHEAD = 10
CTRL_DT = 0.004
SIM_DT = 0.001
CLIP_FPS = 50.0
PHASES = ("STANDBY_PRE", "POLICY", "STANDBY_POST")


def _frozen(value, shape=(NUM_JOINTS,)):
    a = np.asarray(value, dtype=np.float64)
    if a.shape != shape:
        raise ValueError(f"expected shape {shape}, got {a.shape}")
    # The underlying buffer stays immutable even through views and setflags.
    return np.ndarray(shape, dtype=np.float64, buffer=a.tobytes())


# Track B v2 constants in Unitree motor order.
# fmt: off
G1_JOINT_NAMES = (
    "left_hip_pitch_joint", "left_hip_roll_joint", "left_hip_yaw_joint",
    "left_knee_joint", "left_ankle_pitch_joint", "left_ankle_roll_joint",
    "right_hip_pitch_joint", "right_hip_roll_joint", "right_hip_yaw_joint",
    "right_knee_joint", "right_ankle_pitch_joint", "right_ankle_roll_joint",
    "waist_yaw_joint", "waist_roll_joint", "waist_pitch_joint",
    "left_shoulder_pitch_joint", "left_shoulder_roll_joint", "left_shoulder_yaw_joint",
    "left_elbow_joint", "left_wrist_roll_joint", "left_wrist_pitch_joint", "left_wrist_yaw_joint",
    "right_shoulder_pitch_joint", "right_shoulder_roll_joint", "right_shoulder_yaw_joint",
    "right_elbow_joint", "right_wrist_roll_joint", "right_wrist_pitch_joint", "right_wrist_yaw_joint",
)
DEFAULT_JOINT_POS = _frozen([
    -0.312, 0.0, 0.0, 0.669, -0.363, 0.0,
    -0.312, 0.0, 0.0, 0.669, -0.363, 0.0,
    0.0, 0.0, 0.0,
    0.2, 0.2, 0.0, 0.6, 0.0, 0.0, 0.0,
    0.2, -0.2, 0.0, 0.6, 0.0, 0.0, 0.0,
])
JOINT_LOWER = _frozen([
    -2.5307, -0.5236, -2.7576, -0.087267, -0.87267, -0.2618,
    -2.5307, -2.9671, -2.7576, -0.087267, -0.87267, -0.2618,
    -2.618, -0.52, -0.52,
    -3.0892, -1.5882, -2.618, -1.0472, -1.97222, -1.61443, -1.61443,
    -3.0892, -2.2515, -2.618, -1.0472, -1.97222, -1.61443, -1.61443,
])
JOINT_UPPER = _frozen([
    2.8798, 2.9671, 2.7576, 2.8798, 0.5236, 0.2618,
    2.8798, 0.5236, 2.7576, 2.8798, 0.5236, 0.2618,
    2.618, 0.52, 0.52,
    2.6704, 2.2515, 2.618, 2.0944, 1.97222, 1.61443, 1.61443,
    2.6704, 1.5882, 2.618, 2.0944, 1.97222, 1.61443, 1.61443,
])
EFFORT_LIMIT = _frozen([
    88.0, 139.0, 88.0, 139.0, 50.0, 50.0,
    88.0, 139.0, 88.0, 139.0, 50.0, 50.0,
    88.0, 50.0, 50.0,
    25.0, 25.0, 25.0, 25.0, 25.0, 5.0, 5.0,
    25.0, 25.0, 25.0, 25.0, 25.0, 5.0, 5.0,
])
VELOCITY_LIMIT = _frozen([
    32.0, 20.0, 32.0, 20.0, 37.0, 37.0,
    32.0, 20.0, 32.0, 20.0, 37.0, 37.0,
    32.0, 37.0, 37.0,
    37.0, 37.0, 37.0, 37.0, 37.0, 22.0, 22.0,
    37.0, 37.0, 37.0, 37.0, 37.0, 22.0, 22.0,
])
DEFAULT_KP = _frozen([
    40.17923863450712, 99.09842777666111, 40.17923863450712,
    99.09842777666111, 28.50124619574858, 28.50124619574858,
    40.17923863450712, 99.09842777666111, 40.17923863450712,
    99.09842777666111, 28.50124619574858, 28.50124619574858,
    40.17923863450712, 28.50124619574858, 28.50124619574858,
    14.25062309787429, 14.25062309787429, 14.25062309787429,
    14.25062309787429, 14.25062309787429, 16.77832748089279, 16.77832748089279,
    14.25062309787429, 14.25062309787429, 14.25062309787429,
    14.25062309787429, 14.25062309787429, 16.77832748089279, 16.77832748089279,
])
DEFAULT_KD = _frozen([
    2.557889775413375, 6.308801853496639, 2.557889775413375,
    6.308801853496639, 1.814445686584846, 1.814445686584846,
    2.557889775413375, 6.308801853496639, 2.557889775413375,
    6.308801853496639, 1.814445686584846, 1.814445686584846,
    2.557889775413375, 1.814445686584846, 1.814445686584846,
    0.907222843292423, 0.907222843292423, 0.907222843292423,
    0.907222843292423, 0.907222843292423, 1.06814150219, 1.06814150219,
    0.907222843292423, 0.907222843292423, 0.907222843292423,
    0.907222843292423, 0.907222843292423, 1.06814150219, 1.06814150219,
])
KP_MAX = _frozen(([300]*4 + [180]*2)*2 + [180]*3 + ([120]*5 + [40]*2)*2)
KD_MAX = _frozen(([20]*4 + [15]*2)*2 + [15]*3 + ([10]*5 + [4]*2)*2)
# fmt: on
_MID = 0.5 * (JOINT_LOWER + JOINT_UPPER)
_HALF = 0.5 * (JOINT_UPPER - JOINT_LOWER)
SOFT_LOWER = _frozen(_MID - 0.9 * _HALF)
SOFT_UPPER = _frozen(_MID + 0.9 * _HALF)
IDX_LEFT_LEG = tuple(range(6))
IDX_RIGHT_LEG = tuple(range(6, 12))
IDX_WAIST = (12, 13, 14)
IDX_LEFT_ARM = tuple(range(15, 22))
IDX_RIGHT_ARM = tuple(range(22, 29))
IDX_WRIST_PY = (20, 21, 27, 28)
IDX_ANKLE_ROLL = (5, 11)


@dataclass(frozen=True, slots=True)
class MimicObs:
    """Pelvis IMU, encoders and ten reference frames starting at frame_idx."""

    t_s: float
    dt_s: float
    frame_idx: int
    ref_frame_idx: float
    imu_quat_wxyz: np.ndarray
    imu_gyro_b: np.ndarray
    imu_acc_b: np.ndarray
    q29: np.ndarray
    dq29: np.ndarray
    ref_q: np.ndarray
    ref_dq: np.ndarray
    ref_root_pos: np.ndarray
    ref_root_quat: np.ndarray
    ref_root_lin_vel: np.ndarray
    ref_root_ang_vel: np.ndarray
    ref_proj_grav: np.ndarray
    phase: str = "POLICY"

    def __post_init__(self):
        if not isinstance(self.phase, str) or self.phase not in PHASES:
            raise ValueError(f"invalid lifecycle phase {self.phase!r}")
        for name, shape in (
            ("imu_quat_wxyz", (4,)),
            ("imu_gyro_b", (3,)),
            ("imu_acc_b", (3,)),
            ("q29", (NUM_JOINTS,)),
            ("dq29", (NUM_JOINTS,)),
            ("ref_q", (LOOKAHEAD, NUM_JOINTS)),
            ("ref_dq", (LOOKAHEAD, NUM_JOINTS)),
            ("ref_root_pos", (LOOKAHEAD, 3)),
            ("ref_root_quat", (LOOKAHEAD, 4)),
            ("ref_root_lin_vel", (LOOKAHEAD, 3)),
            ("ref_root_ang_vel", (LOOKAHEAD, 3)),
            ("ref_proj_grav", (LOOKAHEAD, 3)),
        ):
            object.__setattr__(self, name, _frozen(getattr(self, name), shape))


@dataclass(frozen=True, slots=True)
class MotorCmd29:
    q_des: np.ndarray
    dq_des: np.ndarray
    kp: np.ndarray
    kd: np.ndarray
    tau_ff: np.ndarray


def clamp_motor_cmd(cmd: MotorCmd29) -> tuple[MotorCmd29, dict]:
    """Snapshot a complete command for the FIFO. G2 permits out-of-range PD targets."""
    if not isinstance(cmd, MotorCmd29):
        raise TypeError("step must return MotorCmd29")
    values, clipped = {}, {}
    for name, lo, hi in (
        ("q_des", None, None),
        ("dq_des", -VELOCITY_LIMIT, VELOCITY_LIMIT),
        ("kp", 0.0, KP_MAX),
        ("kd", 0.0, KD_MAX),
        ("tau_ff", -EFFORT_LIMIT, EFFORT_LIMIT),
    ):
        a = np.asarray(getattr(cmd, name), dtype=np.float64)
        if a.shape != (NUM_JOINTS,) or not np.isfinite(a).all():
            raise ValueError(
                f"{name} must contain 29 finite scalars, got shape {a.shape}"
            )
        if lo is not None:
            bounded = np.clip(a, lo, hi)
            clipped[name] = int(np.count_nonzero(a != bounded))
            a = bounded
        values[name] = _frozen(a)
    return MotorCmd29(**values), clipped


class MimicController(Protocol):
    def reset(
        self,
        nominal_xml_path: str,
        clip_data: dict[str, np.ndarray],
        rig: str = "inspire_no_boom",
    ) -> None: ...

    def step(self, obs: MimicObs) -> MotorCmd29: ...

    def get_state_estimate(self) -> dict[str, Any] | None:
        """Optional diagnostic hook for pelvis_z and world-frame v_xy."""
        return None


# Only policy-facing names belong in the verified import namespace.
__all__ = (
    "CLIP_FPS",
    "CTRL_DT",
    "DEFAULT_JOINT_POS",
    "DEFAULT_KD",
    "DEFAULT_KP",
    "EFFORT_LIMIT",
    "G1_JOINT_NAMES",
    "IDX_ANKLE_ROLL",
    "IDX_LEFT_ARM",
    "IDX_LEFT_LEG",
    "IDX_RIGHT_ARM",
    "IDX_RIGHT_LEG",
    "IDX_WAIST",
    "IDX_WRIST_PY",
    "JOINT_LOWER",
    "JOINT_UPPER",
    "KD_MAX",
    "KP_MAX",
    "LOOKAHEAD",
    "NUM_JOINTS",
    "PHASES",
    "SIM_DT",
    "SOFT_LOWER",
    "SOFT_UPPER",
    "VELOCITY_LIMIT",
    "MimicController",
    "MimicObs",
    "MotorCmd29",
    "clamp_motor_cmd",
)


@dataclass(frozen=True)
class ValidationResult:
    ok: bool
    violations: list[str]
    sloc: int
    imports: list[str]


class AntiCheatError(ValueError):
    pass


# fmt: off
_ALLOWED = frozenset({
    "__future__", "numpy", "math", "mujoco", "scipy", "dataclasses", "typing", "collections",
    "enum", "functools", "itertools", "copy", "statistics", "numbers", "array", "abc", "time",
})
_MJ = frozenset({
    "MjModel", "MjData", "mj_kinematics", "mj_forward", "mj_comPos", "mj_comVel",
    "mj_subtreeVel", "mj_jac", "mj_jacBody", "mj_jacBodyCom", "mj_jacSite",
    "mj_jacSubtreeCom", "mj_rne", "mj_crb", "mj_fullM", "mj_solveM", "mj_objectVelocity",
    "mj_factorM", "mj_jacGeom", "mj_resetData", "mj_resetDataKeyframe", "mj_name2id", "mjtObj", "mjtGeom",
})
_FORBIDDEN = frozenset({
    "torch", "onnxruntime", "onnx", "jax", "flax", "optax", "tensorflow", "keras", "sklearn",
    "xgboost", "lightgbm", "catboost", "safetensors", "h5py", "supermimic",
    "sim_env", "evaluator", "rl_baseline", "render_dance_pk", "os", "sys", "inspect", "importlib",
    "subprocess", "ctypes", "pickle", "marshal", "gc", "io", "pathlib", "socket", "urllib", "http",
    "requests", "shutil", "tempfile", "builtins", "threading", "multiprocessing", "signal", "bdb",
    "pdb", "traceback", "linecache", "operator", "runpy", "code", "platform", "resource",
    "license", "credits", "copyright", "exit", "quit", "clock_settime", "clock_settime_ns",
    "exec", "eval", "compile", "__import__", "open", "globals", "locals", "vars", "getattr",
    "setattr", "delattr", "breakpoint", "input", "help", "_getframe", "rollout", "MjSpec", "mjx",
    "viewer", "Renderer", "GLContext", "ctypeslib", "DataSource", "load_library", "f2py",
    "load_verified_policy", "validate_policy_source", "count_effective_sloc", "gi_frame", "cr_frame",
    "ag_frame", "f_back", "f_globals", "f_locals", "tb_frame", "format_map", "attrgetter",
    "methodcaller", "get_type_hints", "eval_str", "sys_modules", "settrace", "setprofile",
    "ForwardRef", "evaluate_forward_ref", "get_annotations", "getmembers", "getmodule",
    "mju_getXMLDependencies", "mju_writeLog", "mju_threadpool", "from_xml_string", "from_binary_path",
    "as_strided", "set_numeric_ops", "seterrcall", "set_string_function", "set_printoptions",
})
# A force or a damping variable may legitimately be called load or dump.
_IO_MEMBERS = frozenset({
    "load", "loads", "loadtxt", "genfromtxt", "save", "savez", "savez_compressed", "savetxt", "dump",
    "dumps", "fromfile", "tofile", "memmap", "open_memmap", "read_array", "write_array", "fromregex",
    "load_npz", "save_npz", "recfromcsv", "recfromtxt", "read", "write", "read_bytes", "write_bytes",
    "read_text", "write_text", "system", "popen", "source", "lookfor", "show_source", "getsource",
})
# fmt: on


def _source(value: str | Path, is_source: bool) -> str:
    return str(value) if is_source else Path(value).read_text(encoding="utf-8-sig")


def _sloc(source: str, tree: ast.Module) -> int:
    # Track expression spans so code following a docstring on the same line counts.
    docs = {}
    for node in ast.walk(tree):
        if not isinstance(
            node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)
        ):
            continue
        if ast.get_docstring(node, clean=False) is not None:
            expr = node.body[0]
            for line in range(expr.lineno, expr.end_lineno + 1):
                docs[line] = (
                    expr.col_offset if line == expr.lineno else 0,
                    expr.end_col_offset if line == expr.end_lineno else sys.maxsize,
                )
    ignored = {
        tokenize.COMMENT,
        tokenize.NL,
        tokenize.NEWLINE,
        tokenize.INDENT,
        tokenize.DEDENT,
        tokenize.ENDMARKER,
        tokenize.ENCODING,
    }
    lines = set()
    for tok in tokenize.generate_tokens(io.StringIO(source).readline):
        if tok.type in ignored or tok.string == ";":
            continue
        line, col = tok.start
        if line in docs:
            # AST offsets are UTF-8 bytes, tokenize offsets are Unicode characters.
            col = len(tok.line[:col].encode())
            if docs[line][0] <= col < docs[line][1]:
                continue
        for i, part in enumerate(tok.string.split("\n")):
            if part.strip():
                lines.add(line + i)
    return len(lines)


def count_effective_sloc(path_or_source: str | Path, *, is_source: bool = False) -> int:
    source = _source(path_or_source, is_source)
    return _sloc(source, ast.parse(source))


def _mj_member(name: str) -> bool:
    return name in _MJ or (name.startswith("mju_") and name not in _FORBIDDEN)


def _unsafe(name: str, *, bare=False) -> bool:
    return (
        name in _FORBIDDEN
        or (not bare and name in _IO_MEMBERS)
        or name.startswith(("__", "set_mjcb_", "get_mjcb_", "set_mju_", "get_mju_"))
        or (name.startswith("mj_") and name not in _MJ)
    )


def _allowed_import(module: str, member: str | None = None) -> bool:
    if module == "benchmark":
        return member == "contract"
    if module == "benchmark.contract":
        return member is None or member == "*" or member in __all__
    root, *parts = module.split(".")
    if root not in _ALLOWED or (
        parts and root not in {"numpy", "scipy", "collections"}
    ):
        return False
    if member is not None:
        if root == "mujoco":
            return _mj_member(member)
        parts.append(member)
    return all(
        p and p != "*" and not p.startswith("_") and not _unsafe(p) for p in parts
    )


def _imports(tree, violations, imports):
    aliases = {}
    for node in ast.walk(tree):
        if not isinstance(node, (ast.Import, ast.ImportFrom)):
            continue
        for item in node.names:
            if isinstance(node, ast.Import):
                module, member = item.name, None
                aliases[item.asname or module.split(".")[0]] = (
                    module if item.asname else module.split(".")[0]
                )
            else:
                module, member = "." * node.level + (node.module or ""), item.name
                if module == "benchmark" and member == "contract":
                    aliases[item.asname or member] = "benchmark.contract"
                elif module.split(".")[0] in {"numpy", "scipy"}:
                    aliases[item.asname or member] = f"{module}.{member}"
            label = module if member is None else f"{module}.{member}"
            imports.append(label)
            if not _allowed_import(module, member):
                violations.append(f"line {node.lineno}: forbidden import {label}")
    # Keep the same restrictions when a module is given another local name.
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.Name):
            module = aliases.get(node.value.id)
            if module:
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        aliases.setdefault(target.id, module)
    return aliases


def _bad_attribute(node, aliases):
    base = node.value
    root = base
    while isinstance(root, ast.Attribute):
        root = root.value
    if (
        isinstance(root, ast.Name)
        and root.id in aliases
        and (node.attr.startswith("_") or not isinstance(node.ctx, ast.Load))
    ):
        return True
    module = aliases.get(base.id) if isinstance(base, ast.Name) else None
    if (
        isinstance(base, ast.Attribute)
        and base.attr == "contract"
        and isinstance(base.value, ast.Name)
        and aliases.get(base.value.id) == "benchmark"
    ):
        module = "benchmark.contract"
    if _unsafe(node.attr):
        return True
    return module is not None and not _allowed_import(module, node.attr)


def validate_policy_source(
    path_or_source: str | Path, *, is_source: bool = False
) -> ValidationResult:
    """Check a path or source without importing the candidate or executing any of it."""
    source = _source(path_or_source, is_source)
    violations, imports = [], []
    try:
        tree = ast.parse(source)
        sloc = _sloc(source, tree)
    except (SyntaxError, ValueError, tokenize.TokenError, RecursionError) as exc:
        return ValidationResult(False, [f"invalid Python: {exc}"], 0, [])

    aliases = _imports(tree, violations, imports)
    for node in ast.walk(tree):
        reason = None
        if (
            isinstance(node, ast.Name)
            and node.id != "__name__"
            and _unsafe(node.id, bare=True)
        ):
            reason = f"forbidden name {node.id}"
        elif isinstance(node, ast.Attribute) and _bad_attribute(node, aliases):
            reason = f"forbidden attribute {node.attr}"
        elif isinstance(node, ast.MatchClass) and any(
            _unsafe(a) or a == "from_xml_path" for a in node.kwd_attrs
        ):
            reason = "forbidden pattern attribute"
        elif isinstance(node, (ast.List, ast.Tuple, ast.Set, ast.Dict)):
            count = sum(
                isinstance(x, ast.Constant)
                and isinstance(x.value, (int, float, complex))
                for x in ast.walk(node)
            )
            if count > 512:
                reason = "numeric literal container exceeds 512 elements"
        elif isinstance(node, ast.Constant):
            val = node.value
            if (isinstance(val, bytes) and len(val) > 1024) or (
                isinstance(val, str)
                and len(val) > 1024
                and re.fullmatch(r"[a-zA-Z0-9+/=_\s-]+", val)
            ):
                reason = "encoded literal exceeds 1024 bytes"
            elif isinstance(val, str) and re.search(r"\{[^{}]*\.__", val):
                reason = "dunder attribute in format string"
        if reason:
            violations.append(f"line {node.lineno}: {reason}")
    return ValidationResult(not violations, violations, sloc, imports)


class _NominalModel:
    @staticmethod
    def from_xml_path(filename):
        import mujoco

        from hl_g1_wbc.assets import nominal_cache_dir

        allowed_dirs = {
            (Path(__file__).resolve().parent / "_nominal_cache").resolve(),
            nominal_cache_dir().resolve(),
        }
        path = Path(filename).resolve()
        if path.parent not in allowed_dirs or path.name not in {
            "g1_unitree_nominal_unitree_bare.xml",
            "g1_unitree_nominal_inspire_no_boom.xml",
        }:
            raise AntiCheatError("only the nominal G1 XML can be loaded")
        return mujoco.MjModel.from_xml_path(str(path))


def _compile_policy(source, path):
    # A genuine MjModel is needed by the numerical routines. Its instances
    # also expose the native static XML loader. Route every such lookup
    # through the same path check, even for aliases of the native class.
    tree = ast.parse(source, filename=str(path))
    for node in ast.walk(tree):
        if isinstance(node, ast.Attribute) and node.attr == "from_xml_path":
            if not isinstance(node.ctx, ast.Load):
                raise AntiCheatError("cannot modify the nominal model loader")
            node.value = ast.copy_location(
                ast.Name(id="__nominal_model__", ctx=ast.Load()), node.value
            )
    return compile(tree, str(path), "exec", dont_inherit=True)


def _policy_builtins():
    # Give each candidate its own public namespace. Rebinding a module alias
    # cannot expose the evaluator, the real import machinery or the physics loop.
    package = ModuleType("benchmark")
    contract = package.contract = ModuleType("benchmark.contract")
    contract.__all__ = __all__
    for key in __all__:
        value = globals()[key]
        # Even shape/dtype metadata edits must be private to the candidate.
        setattr(
            contract, key, _frozen(value) if isinstance(value, np.ndarray) else value
        )
    physics = ModuleType("mujoco")

    def guarded_import(name, globals=None, locals=None, fromlist=(), level=0):
        # Pybind obtains the NumPy C API lazily on its first array argument.
        if name in {"numpy._core.multiarray", "numpy.core.multiarray"}:
            return builtins.__import__(name, globals, locals, fromlist, level)
        if level or not all(
            _allowed_import(name, member) for member in fromlist or (None,)
        ):
            raise AntiCheatError(f"forbidden import {name}")
        if name in ("benchmark", "benchmark.contract"):
            return contract if name == "benchmark.contract" and fromlist else package
        if name == "mujoco":
            if not hasattr(physics, "MjData"):
                import mujoco

                for key in dir(mujoco):
                    if _mj_member(key):
                        setattr(physics, key, getattr(mujoco, key))
                physics.MjModel = _NominalModel
            return physics
        return builtins.__import__(name, globals, locals, fromlist, level)

    allowed = {k: v for k, v in vars(builtins).items() if not _unsafe(k, bare=True)}
    allowed.update(
        __build_class__=builtins.__build_class__,
        __import__=guarded_import,
        __nominal_model__=_NominalModel,
    )
    return allowed


def load_verified_policy(
    policy_path: str | Path,
) -> tuple[MimicController, ValidationResult]:
    """Compile only the text validated here, without bytecode caches or a second read."""
    path = Path(policy_path).resolve()
    source = _source(path, False)
    result = validate_policy_source(source, is_source=True)
    if not result.ok:
        raise AntiCheatError("\n".join(result.violations))
    name = f"_track_c_policy_{id(result)}"
    module = ModuleType(name)
    module.__file__ = str(path)
    module.__builtins__ = _policy_builtins()
    sys.modules[name] = module  # Required by dataclasses with postponed annotations.
    try:
        exec(_compile_policy(source, path), module.__dict__)  # noqa: S102
        factory = getattr(module, "create_policy", None) or getattr(
            module, "PolicyS0", None
        )
        if not callable(factory):
            raise TypeError("policy must define PolicyS0 or create_policy")
        controller = factory()
        if not all(
            callable(getattr(controller, key, None)) for key in ("reset", "step")
        ):
            raise TypeError("controller must provide reset and step")
        return controller, result
    finally:
        sys.modules.pop(name, None)
