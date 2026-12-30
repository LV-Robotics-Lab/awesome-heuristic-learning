"""Strict zero-cheat Dual-Arm 14-DOF MuJoCo tabletop environment."""

from __future__ import annotations

from dataclasses import dataclass, replace
import math
import cv2
import mujoco
import numpy as np
from scipy.optimize import linear_sum_assignment

from .mjcf_builder import (
    BASES,
    BLOCK_HALF_H,
    BLOCK_HALF_XY,
    DW,
    H0,
    L1,
    L2,
    RAIL_Y,
    SLOT_DX,
    Z_WC,
    BlockSpec,
    build_mjcf,
)
from .textures import (
    LETTERS,
    PASTEL_NAMES,
    TEST_FONTS,
    TRAIN_FONTS,
    ensure_all_textures,
    generate_pastel_letter_texture,
)

VALID_STUDIO_CAMERAS = ("showcase", "front_rail", "top_studio", "overhead")


def apply_camera_degradation(
    img: np.ndarray,
    noise_std: float = 0.0,
    brightness: float = 1.0,
    blur_sigma: float = 0.0,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Apply real-time optical defocus blur, brightness scaling, and Gaussian sensor noise."""
    if noise_std <= 0.0 and abs(brightness - 1.0) < 1e-6 and blur_sigma <= 0.0:
        return img.copy()
    out = img.astype(np.float32, copy=True)
    if blur_sigma > 0.0:
        s = float(min(blur_sigma, 4.0))
        out = cv2.GaussianBlur(out, (0, 0), sigmaX=s, sigmaY=s, borderType=cv2.BORDER_REFLECT_101)
    if abs(brightness - 1.0) >= 1e-6:
        out *= float(brightness)
    if noise_std > 0.0:
        gen = rng if rng is not None else np.random.default_rng()
        out += gen.normal(0.0, float(noise_std), size=out.shape).astype(np.float32)
    return np.clip(np.round(out), 0, 255).astype(np.uint8)


def _obb_overlap_clear(
    x1: float,
    y1: float,
    yaw1: float,
    x2: float,
    y2: float,
    yaw2: float,
    half: float = BLOCK_HALF_XY,
    min_gap: float = 0.0025,
) -> bool:
    """Exact 2D SAT check ensuring two rotated square blocks have >= min_gap clearance."""
    dx, dy = x2 - x1, y2 - y1
    for a in (yaw1, yaw1 + math.pi * 0.5, yaw2, yaw2 + math.pi * 0.5):
        ax, ay = math.cos(a), math.sin(a)
        dist = abs(dx * ax + dy * ay)
        r1 = half * (abs(math.cos(yaw1) * ax + math.sin(yaw1) * ay) + abs(-math.sin(yaw1) * ax + math.cos(yaw1) * ay))
        r2 = half * (abs(math.cos(yaw2) * ax + math.sin(yaw2) * ay) + abs(-math.sin(yaw2) * ax + math.cos(yaw2) * ay))
        if dist >= r1 + r2 + min_gap:
            return True
    return False

N_SUBSTEPS = 16
OVERHEAD_MPP = 0.001875  # 0.600 m / 320 px at z = 0.018 m
WRIST_FOVY_DEG = 48.0
C2_LETTERS = frozenset("HINOSXZ")

HOME_POS: tuple[tuple[float, float, float, float, float], ...] = (
    (-0.25, 0.19, 0.20, math.pi / 2.0, 0.034),
    (0.25, 0.19, 0.20, math.pi / 2.0, 0.034),
)

# Common confusable distractors for Stage 2/3 clutter.
CONFUSABLE_POOL = "BDEFGHIJKLNOPQRTVWXYZ"


def wrap_pi(a: float) -> float:
    return (a + math.pi) % (2.0 * math.pi) - math.pi


def ik(arm: int, x: float, y: float, z: float, yaw: float, grip: float) -> list[float]:
    """Exact §1.3 singularity-free closed-form 6-DOF IK + gripper half-opening."""
    bx, by = BASES[arm]
    dx, dy = x - bx, y - by
    q1 = math.atan2(dy, dx)
    r = max(math.hypot(dx, dy), 0.04)
    dz = (z + DW) - H0
    d2 = min(r * r + dz * dz, (L1 + L2 - 0.010) ** 2)
    c3 = max(-1.0, min(1.0, (d2 - L1 * L1 - L2 * L2) / (2.0 * L1 * L2)))
    q3 = math.acos(c3)
    q2 = math.atan2(r, dz) - math.atan2(L2 * math.sin(q3), L1 + L2 * c3)
    q4 = math.pi - q2 - q3
    q5 = 0.0
    q6 = ((q1 + math.pi - yaw + math.pi / 2.0) % math.pi) - math.pi / 2.0
    grip_c = max(0.004, min(0.036, float(grip)))
    return [q1, q2, q3, q4, q5, q6, grip_c]


def fk(arm: int, q: np.ndarray | list[float]) -> tuple[float, float, float, float]:
    """Exact §1.3 closed-form FK returning (x, y, z_tip, psi_world)."""
    bx, by = BASES[arm]
    q1, q2, q3, _, _, q6 = (float(q[i]) for i in range(6))
    r = L1 * math.sin(q2) + L2 * math.sin(q2 + q3)
    z = H0 + L1 * math.cos(q2) + L2 * math.cos(q2 + q3) - DW
    return bx + r * math.cos(q1), by + r * math.sin(q1), z, wrap_pi(q1 + math.pi - q6)


def slot_positions(target_word: str) -> list[tuple[float, float, float]]:
    L = len(target_word)
    return [((k - 0.5 * (L - 1)) * SLOT_DX, RAIL_Y, BLOCK_HALF_H) for k in range(L)]


@dataclass(frozen=True)
class MjObs:
    overhead: np.ndarray     # (240, 320, 3) uint8 RGB
    wrist_l: np.ndarray      # (64, 64, 3) uint8 RGB
    wrist_r: np.ndarray      # (64, 64, 3) uint8 RGB
    qpos: np.ndarray         # (14,) float32 — [l_j1..l_j6, l_grip, r_j1..r_j6, r_grip]
    qvel: np.ndarray         # (14,) float32 — joint velocities of the 14 actuated joints
    grip_force: np.ndarray   # (2,) float32 — [|actuator_force[6]|, |actuator_force[13]|]
    step: int
    target_word: str


@dataclass(frozen=True)
class MjScenario:
    stage: str               # "stage1_perturb" | "stage2_clutter" | "stage3_unseen"
    seed: int
    target_word: str
    n_distractors: int = 0
    n_blockers: int = 0
    perturb_enabled: bool = False
    perturb_count: int = 0
    fonts: tuple[str, ...] = TRAIN_FONTS
    max_steps: int = 650
    color_mode: str = "maple"         # "maple" | "random_pastel"
    tight_clutter: bool = False       # spawn 1-2 close pairs/triples at 47-49 mm c-to-c (5-7 mm gap)
    extra_required_letters: str = ""  # extra letters spawned from Step 0 for unbroken multi-word queues


@dataclass
class _ActivePerturb:
    body_id: int
    letter: str
    kind: str                # "drag" | "knock"
    target_xy: np.ndarray
    target_yaw: float
    steps_left: int
    total_steps: int


class DualArmMuJoCoEnv:
    """Real 3D MuJoCo dual-arm 14-DOF block-spelling environment."""

    def __init__(self, ensure_textures: bool = True) -> None:
        if ensure_textures:
            ensure_all_textures()
        self.model: mujoco.MjModel | None = None
        self.data: mujoco.MjData | None = None
        self._r_overhead: mujoco.Renderer | None = None
        self._r_wrist: mujoco.Renderer | None = None
        self._r_showcase: mujoco.Renderer | None = None
        self._r_showcase_size: tuple[int, int] = (0, 0)
        self._n_built_slots: int = 0
        self._slot_geom_ids: list[tuple[int, int, int, int]] = []
        self.scenario: MjScenario | None = None
        self._step_idx: int = 0
        self._rng: np.random.Generator = np.random.default_rng(0)

        # Cached MuJoCo indices (strictly private — never exposed in MjObs!)
        self._arm_qadr: np.ndarray = np.zeros(14, dtype=np.int32)
        self._arm_vadr: np.ndarray = np.zeros(14, dtype=np.int32)
        self._finger_qadr: np.ndarray = np.zeros(4, dtype=np.int32)
        self._finger_vadr: np.ndarray = np.zeros(4, dtype=np.int32)
        self._tip_site_ids: tuple[int, int] = (-1, -1)
        self._perturb_mocap_id: int = -1
        self._block_names: list[str] = []
        self._block_letters: list[str] = []
        self._block_body_ids: list[int] = []
        self._block_qadr: list[int] = []
        self._block_vadr: list[int] = []

        # Perturbation state machine
        self._perturbs_done: int = 0
        self._last_perturb_step: int = -999
        self._active_perturb: _ActivePerturb | None = None
        self._ctrl_low: np.ndarray = np.zeros(14, dtype=np.float64)
        self._ctrl_high: np.ndarray = np.zeros(14, dtype=np.float64)

    def _free_renderers(self) -> None:
        for attr in ("_r_overhead", "_r_wrist", "_r_showcase"):
            r = getattr(self, attr)
            if r is not None:
                try:
                    r.close()
                except Exception:
                    pass
                setattr(self, attr, None)
        self._r_showcase_size = (0, 0)

    def close(self) -> None:
        self._free_renderers()
        self.model = None
        self.data = None

    def _sample_blocks(self, sc: MjScenario, rng: np.random.Generator) -> list[BlockSpec]:
        if sc.color_mode not in ("maple", "random_pastel"):
            raise ValueError(f"Unsupported color_mode: {sc.color_mode!r} (expected 'maple' or 'random_pastel')")
        word = sc.target_word.upper()
        extra = "".join(ch for ch in sc.extra_required_letters.upper() if ch in LETTERS)
        L = len(word)
        slots = slot_positions(word)
        specs: list[BlockSpec] = []
        placed_xy: list[tuple[float, float]] = []
        placed_pose: list[tuple[float, float, float]] = []

        def pick_color() -> str:
            if sc.color_mode == "random_pastel":
                return str(PASTEL_NAMES[int(rng.integers(0, len(PASTEL_NAMES)))])
            return ""

        def ensure_color_tex(color_name: str, font_name: str, letter: str) -> None:
            if color_name:
                generate_pastel_letter_texture(color_name, font_name, letter)

        def ok_xy(x: float, y: float, min_d: float = 0.056) -> bool:
            return all(math.hypot(x - px, y - py) >= min_d for px, py in placed_xy)

        def pick_scatter(min_d: float = 0.056) -> tuple[float, float]:
            for md in (min_d, 0.053, 0.050):
                for _ in range(400):
                    x = float(rng.uniform(-0.235, 0.235))
                    y = float(rng.uniform(-0.072, 0.145))
                    if ok_xy(x, y, md):
                        return x, y
            # Deterministic fallback grid if extremely crowded
            for gy in np.linspace(-0.068, 0.140, 5):
                for gx in np.linspace(-0.23, 0.23, 9):
                    if ok_xy(float(gx), float(gy), 0.048):
                        return float(gx), float(gy)
            raise RuntimeError("Failed to place non-overlapping block")

        def pick_tight_pose(anchor_idx: int) -> tuple[float, float, float] | None:
            """Find a safe 47-49 mm (5-7 mm gap) neighbor next to an existing scatter block."""
            ax, ay, ayaw = placed_pose[anchor_idx]
            # Align candidate axis to anchor's face normals so rotated corners NEVER collide!
            axes = [wrap_pi(ayaw + k * math.pi * 0.5) for k in range(4)]
            rng.shuffle(axes)
            for ang in axes:
                dist = float(rng.uniform(0.047, 0.049))
                cx = ax + dist * math.cos(ang)
                cy = ay + dist * math.sin(ang)
                if not (-0.230 <= cx <= 0.230 and -0.070 <= cy <= 0.140):
                    continue
                cyaw = wrap_pi(ayaw + float(rng.uniform(-0.07, 0.07)))
                clear = True
                for j, (px, py, pyaw) in enumerate(placed_pose):
                    d = math.hypot(cx - px, cy - py)
                    if j == anchor_idx:
                        if d < 0.0465 or not _obb_overlap_clear(ax, ay, ayaw, cx, cy, cyaw, min_gap=0.0035):
                            clear = False
                            break
                    else:
                        if d < 0.056 and not (d >= 0.0465 and _obb_overlap_clear(px, py, pyaw, cx, cy, cyaw, min_gap=0.0035)):
                            clear = False
                            break
                if clear:
                    return cx, cy, cyaw
            return None

        # When tight_clutter=True, schedule 1-2 deliberate close pairs/triples inside scatter zone.
        tight_remaining = 0
        tight_anchors: list[int] = []
        if sc.tight_clutter:
            n_clusters = int(rng.integers(1, 3))
            tight_remaining = n_clusters  # each cluster adds 1-2 tight neighbors

        # 1. Target word blocks (+ optional extra_required_letters for unbroken multi-word queues)
        fonts = sc.fonts if sc.fonts else TRAIN_FONTS
        required = word + extra
        for i, ch in enumerate(required):
            x, y = pick_scatter(0.058)
            yaw = float(rng.uniform(-math.pi, math.pi))
            placed_tight = False
            if sc.tight_clutter and i >= 1 and tight_remaining > 0 and (i == 1 or rng.random() < 0.6):
                # Try attaching to an existing scatter block (pair or triple).
                cand_anchors = list(range(len(placed_pose)))
                rng.shuffle(cand_anchors)
                for a_idx in cand_anchors:
                    res = pick_tight_pose(a_idx)
                    if res is not None:
                        x, y, yaw = res
                        tight_anchors.append(len(specs))
                        tight_remaining -= 1
                        placed_tight = True
                        break
            fnt = str(fonts[int(rng.integers(0, len(fonts)))])
            clr = pick_color()
            ensure_color_tex(clr, fnt, ch)
            specs.append(BlockSpec(f"blk_{i:02d}_{ch}", ch, fnt, x, y, yaw, color=clr))
            placed_xy.append((x, y))
            placed_pose.append((x, y, yaw))
            # If we placed a cluster pair and RNG favors a triple, keep one slot open for next block.
            if placed_tight and len(tight_anchors) == 1 and tight_remaining == 0 and rng.random() < 0.5:
                tight_remaining = 1

        # 2. Optional rail blockers (distractors intentionally placed right on target slots)
        target_set = set(required)
        non_target = [c for c in LETTERS if c not in target_set]
        conf_pool = [c for c in CONFUSABLE_POOL if c not in target_set]
        blocker_slots = rng.permutation(L)[: min(sc.n_blockers, L)]
        idx = len(specs)
        for s_idx in blocker_slots:
            sx, sy, _ = slots[int(s_idx)]
            sx += float(rng.uniform(-0.004, 0.004))
            sy += float(rng.uniform(-0.004, 0.004))
            if not ok_xy(sx, sy, 0.050):
                continue
            ch = str(conf_pool[int(rng.integers(0, len(conf_pool)))]) if conf_pool else str(non_target[0])
            yaw = float(rng.uniform(-math.pi, math.pi))
            fnt = str(fonts[int(rng.integers(0, len(fonts)))])
            clr = pick_color()
            ensure_color_tex(clr, fnt, ch)
            specs.append(BlockSpec(f"blk_{idx:02d}_{ch}", ch, fnt, sx, sy, yaw, color=clr))
            placed_xy.append((sx, sy))
            placed_pose.append((sx, sy, yaw))
            idx += 1

        # 3. Remaining distractors in scatter zone
        n_rem = max(0, sc.n_distractors - (idx - len(required)))
        for _ in range(n_rem):
            x, y = pick_scatter(0.054)
            yaw = float(rng.uniform(-math.pi, math.pi))
            if sc.tight_clutter and tight_remaining > 0:
                scatter_indices = [
                    j for j, (_, py, _) in enumerate(placed_pose) if py > -0.090
                ]
                rng.shuffle(scatter_indices)
                for a_idx in scatter_indices:
                    res = pick_tight_pose(a_idx)
                    if res is not None:
                        x, y, yaw = res
                        tight_remaining -= 1
                        break
            use_conf = bool(conf_pool) and (rng.random() < 0.65)
            pool = conf_pool if use_conf else non_target
            ch = str(pool[int(rng.integers(0, len(pool)))])
            fnt = str(fonts[int(rng.integers(0, len(fonts)))])
            clr = pick_color()
            ensure_color_tex(clr, fnt, ch)
            specs.append(BlockSpec(f"blk_{idx:02d}_{ch}", ch, fnt, x, y, yaw, color=clr))
            placed_xy.append((x, y))
            placed_pose.append((x, y, yaw))
            idx += 1

        return specs

    def reset(self, scenario: MjScenario, custom_blocks: list[BlockSpec] | None = None) -> MjObs:
        """Reset MuJoCo world for a scenario. `custom_blocks` is for unit verification only."""
        self.scenario = scenario
        self._rng = np.random.default_rng(scenario.seed)
        self._step_idx = 0
        self._perturbs_done = 0
        self._last_perturb_step = -999
        self._active_perturb = None

        specs = custom_blocks if custom_blocks is not None else self._sample_blocks(scenario, self._rng)
        n_vis_slots = len(scenario.target_word)
        n_built_slots = max(n_vis_slots, 9) if scenario.extra_required_letters else n_vis_slots
        xml = build_mjcf(specs, n_slots=n_built_slots, visible_slots=n_vis_slots)

        self._free_renderers()
        self.model = mujoco.MjModel.from_xml_string(xml)
        self.data = mujoco.MjData(self.model)
        self._n_built_slots = n_built_slots
        self._slot_geom_ids = [
            (
                int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_GEOM, f"slot_frame_{k}_b")),
                int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_GEOM, f"slot_frame_{k}_t")),
                int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_GEOM, f"slot_frame_{k}_l")),
                int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_GEOM, f"slot_frame_{k}_r")),
            )
            for k in range(n_built_slots)
        ]

        # Cache actuator control bounds
        self._ctrl_low = self.model.actuator_ctrlrange[:, 0].copy()
        self._ctrl_high = self.model.actuator_ctrlrange[:, 1].copy()

        # Cache joint addresses
        rev_names = [f"{p}_j{k}" for p in ("l", "r") for k in range(1, 7)]
        qadr_list = []
        vadr_list = []
        for idx_arm, p in enumerate(("l", "r")):
            for k in range(1, 7):
                jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, f"{p}_j{k}")
                qadr_list.append(int(self.model.jnt_qposadr[jid]))
                vadr_list.append(int(self.model.jnt_dofadr[jid]))
            # Placeholder for gripper slot; we compute exact mean of finger_l/r below.
            fl = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, f"{p}_finger_l")
            fr = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, f"{p}_finger_r")
            self._finger_qadr[2 * idx_arm] = int(self.model.jnt_qposadr[fl])
            self._finger_qadr[2 * idx_arm + 1] = int(self.model.jnt_qposadr[fr])
            self._finger_vadr[2 * idx_arm] = int(self.model.jnt_dofadr[fl])
            self._finger_vadr[2 * idx_arm + 1] = int(self.model.jnt_dofadr[fr])
            qadr_list.append(-1)
            vadr_list.append(-1)
        self._arm_qadr = np.array(qadr_list, dtype=np.int32)
        self._arm_vadr = np.array(vadr_list, dtype=np.int32)

        self._tip_site_ids = (
            int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_SITE, "l_tip")),
            int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_SITE, "r_tip")),
        )
        mbody = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "perturb_marker")
        self._perturb_mocap_id = int(self.model.body_mocapid[mbody])

        self._block_names = [s.name for s in specs]
        self._block_letters = [s.letter for s in specs]
        self._block_body_ids = [
            int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, s.name)) for s in specs
        ]
        self._block_qadr = []
        self._block_vadr = []
        for s in specs:
            jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, f"{s.name}_free")
            self._block_qadr.append(int(self.model.jnt_qposadr[jid]))
            self._block_vadr.append(int(self.model.jnt_dofadr[jid]))

        # Initialize arms directly at Home poses (open grippers)
        q_l = ik(0, *HOME_POS[0])
        q_r = ik(1, *HOME_POS[1])
        ctrl_init = np.array(q_l + q_r, dtype=np.float64)
        for i in range(6):
            self.data.qpos[self._arm_qadr[i]] = q_l[i]
            self.data.qpos[self._arm_qadr[7 + i]] = q_r[i]
        self.data.qpos[self._finger_qadr[0]] = q_l[6]
        self.data.qpos[self._finger_qadr[1]] = q_l[6]
        self.data.qpos[self._finger_qadr[2]] = q_r[6]
        self.data.qpos[self._finger_qadr[3]] = q_r[6]
        self.data.ctrl[:] = ctrl_init

        # Hide perturbation marker below table
        self.data.mocap_pos[self._perturb_mocap_id] = [0.0, 0.0, -1.0]
        mujoco.mj_forward(self.model, self.data)

        # Settle blocks onto tabletop
        for _ in range(30):
            mujoco.mj_step(self.model, self.data)

        # Create crisp offscreen renderers (reuse same 64x64 renderer for wrist_l & wrist_r)
        self._r_overhead = mujoco.Renderer(self.model, height=240, width=320)
        self._r_wrist = mujoco.Renderer(self.model, height=64, width=64)

        return self._build_obs()

    def _get_qpos_qvel_14(self) -> tuple[np.ndarray, np.ndarray]:
        assert self.data is not None
        q = np.empty(14, dtype=np.float32)
        v = np.empty(14, dtype=np.float32)
        for i in range(6):
            q[i] = self.data.qpos[self._arm_qadr[i]]
            v[i] = self.data.qvel[self._arm_vadr[i]]
            q[7 + i] = self.data.qpos[self._arm_qadr[7 + i]]
            v[7 + i] = self.data.qvel[self._arm_vadr[7 + i]]
        q[6] = 0.5 * (self.data.qpos[self._finger_qadr[0]] + self.data.qpos[self._finger_qadr[1]])
        v[6] = 0.5 * (self.data.qvel[self._finger_vadr[0]] + self.data.qvel[self._finger_vadr[1]])
        q[13] = 0.5 * (self.data.qpos[self._finger_qadr[2]] + self.data.qpos[self._finger_qadr[3]])
        v[13] = 0.5 * (self.data.qvel[self._finger_vadr[2]] + self.data.qvel[self._finger_vadr[3]])
        return q, v

    def _build_obs(self) -> MjObs:
        assert self.data is not None and self.scenario is not None
        assert self._r_overhead is not None and self._r_wrist is not None

        self._r_overhead.update_scene(self.data, camera="overhead")
        overhead = self._r_overhead.render().copy()

        self._r_wrist.update_scene(self.data, camera="wrist_l")
        wrist_l = self._r_wrist.render().copy()

        self._r_wrist.update_scene(self.data, camera="wrist_r")
        wrist_r = self._r_wrist.render().copy()

        qpos, qvel = self._get_qpos_qvel_14()
        gforce = np.array(
            [abs(float(self.data.actuator_force[6])), abs(float(self.data.actuator_force[13]))],
            dtype=np.float32,
        )
        return MjObs(
            overhead=overhead,
            wrist_l=wrist_l,
            wrist_r=wrist_r,
            qpos=qpos,
            qvel=qvel,
            grip_force=gforce,
            step=self._step_idx,
            target_word=self.scenario.target_word.upper(),
        )

    def switch_target_word(self, new_word: str) -> MjObs:
        """Update target word & rail slot visual markers in-place (ZERO block teleport/respawn)."""
        assert self.model is not None and self.data is not None and self.scenario is not None
        cleaned = new_word.strip().upper()
        if not cleaned or not all(ch in LETTERS for ch in cleaned):
            raise ValueError(f"Invalid target word: {new_word!r}")
        self.scenario = replace(self.scenario, target_word=cleaned)
        L = len(cleaned)
        for k, (gb, gt, gl, gr) in enumerate(self._slot_geom_ids):
            if k < L:
                sx = (k - 0.5 * (L - 1)) * SLOT_DX
                sz = 0.0004
            else:
                sx = 0.0
                sz = -1.0
            self.model.geom_pos[gb] = (sx, RAIL_Y - 0.0235, sz)
            self.model.geom_pos[gt] = (sx, RAIL_Y + 0.0235, sz)
            self.model.geom_pos[gl] = (sx - 0.0235, RAIL_Y, sz)
            self.model.geom_pos[gr] = (sx + 0.0235, RAIL_Y, sz)
        mujoco.mj_forward(self.model, self.data)
        return self._build_obs()

    def render_showcase(self, camera: str = "showcase", width: int = 1280, height: int = 720) -> np.ndarray:
        """Render studio camera view (for video/UI capture ONLY; never passed to policy)."""
        assert self.model is not None and self.data is not None
        if camera not in VALID_STUDIO_CAMERAS:
            raise ValueError(f"Unknown camera {camera!r}; expected one of {VALID_STUDIO_CAMERAS}")
        if self._r_showcase is None or self._r_showcase_size != (width, height):
            if self._r_showcase is not None:
                try:
                    self._r_showcase.close()
                except Exception:
                    pass
            self._r_showcase = mujoco.Renderer(self.model, height=height, width=width)
            self._r_showcase_size = (width, height)
        self._r_showcase.update_scene(self.data, camera=camera)
        return self._r_showcase.render().copy()

    def _block_yaw(self, bid: int) -> float:
        assert self.data is not None
        rmat = self.data.xmat[bid].reshape(3, 3)
        return math.atan2(float(rmat[1, 0]), float(rmat[0, 0]))

    def _block_rzz(self, bid: int) -> float:
        assert self.data is not None
        return float(self.data.xmat[bid].reshape(3, 3)[2, 2])

    def _arm_tip_z(self, arm: int) -> float:
        assert self.data is not None
        return float(self.data.site_xpos[self._tip_site_ids[arm]][2])

    def _is_slot_occupied_by_letter(self, slot_xy: tuple[float, float], letter: str) -> int | None:
        """Return block index resting cleanly on slot_xy matching letter, else None."""
        assert self.data is not None
        sx, sy = slot_xy
        for i, bid in enumerate(self._block_body_ids):
            if self._block_letters[i] != letter:
                continue
            pos = self.data.xpos[bid]
            if (
                abs(float(pos[0]) - sx) <= 0.020
                and abs(float(pos[1]) - sy) <= 0.020
                and abs(float(pos[2]) - BLOCK_HALF_H) <= 0.006
            ):
                return i
        return None

    def _maybe_trigger_perturb(self) -> None:
        assert self.data is not None and self.scenario is not None
        sc = self.scenario
        if not sc.perturb_enabled or self._active_perturb is not None:
            return
        if self._perturbs_done >= max(1, sc.perturb_count):
            return

        word = sc.target_word.upper()
        slots = slot_positions(word)
        placed_indices: list[int] = []
        for k, ch in enumerate(word):
            bi = self._is_slot_occupied_by_letter((slots[k][0], slots[k][1]), ch)
            if bi is not None:
                placed_indices.append(bi)

        trigger = False
        if self._perturbs_done == 0:
            if (len(placed_indices) >= 1 and self._step_idx >= 55) or self._step_idx >= 120:
                trigger = True
        else:
            if self._step_idx - self._last_perturb_step >= 110:
                trigger = True

        if not trigger:
            return

        # Choose a block NOT currently pinched between gripper pads so physics drag is clean.
        tips = [self.data.site_xpos[self._tip_site_ids[a]] for a in (0, 1)]
        qpos, _ = self._get_qpos_qvel_14()
        grips = (float(qpos[6]), float(qpos[13]))

        def held_by_arm(bid: int) -> bool:
            bp = self.data.xpos[bid]
            for a in (0, 1):
                if grips[a] < 0.025 and np.linalg.norm(bp - tips[a]) < 0.048:
                    return True
            return False

        # Prefer knocking a placed rail block first; fall back to dragging an unplaced block.
        cand_idx: int | None = None
        kind = "knock"
        for bi in placed_indices:
            if not held_by_arm(self._block_body_ids[bi]):
                cand_idx = bi
                kind = "knock"
                break
        if cand_idx is None:
            word_set = set(word)
            for i, bid in enumerate(self._block_body_ids):
                if self._block_letters[i] in word_set and not held_by_arm(bid):
                    if float(self.data.xpos[bid][2]) < 0.022:
                        cand_idx = i
                        kind = "drag"
                        break
        if cand_idx is None:
            return

        bid = self._block_body_ids[cand_idx]
        cur = self.data.xpos[bid][:2].copy()
        cur_yaw = self._block_yaw(bid)

        # Pick an unobstructed landing spot in scatter zone
        best_xy = np.array([0.0, 0.02], dtype=np.float64)
        for _ in range(80):
            if kind == "knock":
                dist = float(self._rng.uniform(0.08, 0.14))
                ang = float(self._rng.uniform(0.35 * math.pi, 0.65 * math.pi))  # forward-up into scatter
                cand = cur + np.array([dist * math.cos(ang), abs(dist * math.sin(ang))])
            else:
                dist = float(self._rng.uniform(0.10, 0.14))
                ang = float(self._rng.uniform(-math.pi, math.pi))
                cand = cur + np.array([dist * math.cos(ang), dist * math.sin(ang)])
            cand[0] = float(np.clip(cand[0], -0.21, 0.21))
            cand[1] = float(np.clip(cand[1], -0.06, 0.13))
            if np.linalg.norm(cand - cur) < 0.07:
                continue
            clear = True
            for j, obid in enumerate(self._block_body_ids):
                if j == cand_idx:
                    continue
                if float(np.linalg.norm(cand - self.data.xpos[obid][:2])) < 0.058:
                    clear = False
                    break
            if clear:
                best_xy = cand
                break

        dyaw = float(self._rng.uniform(math.radians(24), math.radians(40)))
        if self._rng.random() < 0.5:
            dyaw = -dyaw

        self._active_perturb = _ActivePerturb(
            body_id=bid,
            letter=self._block_letters[cand_idx],
            kind=kind,
            target_xy=best_xy,
            target_yaw=wrap_pi(cur_yaw + dyaw),
            steps_left=24,
            total_steps=24,
        )
        self._perturbs_done += 1
        self._last_perturb_step = self._step_idx

    def _apply_perturb_force(self) -> None:
        """Apply smooth damped spring force/torque (no teleports!) to perturbed block."""
        assert self.data is not None
        self.data.xfrc_applied[:] = 0.0
        ap = self._active_perturb
        if ap is None:
            self.data.mocap_pos[self._perturb_mocap_id] = [0.0, 0.0, -1.0]
            return

        bid = ap.body_id
        pos = self.data.xpos[bid]
        vel = self.data.cvel[bid][3:6]
        wz = float(self.data.cvel[bid][2])
        cur_yaw = self._block_yaw(bid)

        # Position amber 3D human pointer halo flush on table around block, sphere hovering above
        self.data.mocap_pos[self._perturb_mocap_id] = [float(pos[0]), float(pos[1]), 0.0]

        # Smooth PD drag force toward target_xy, capped at 3.0 N
        fxy = 18.0 * (ap.target_xy - pos[:2]) - 2.5 * vel[:2]
        fnorm = float(np.linalg.norm(fxy))
        if fnorm > 3.0:
            fxy *= 3.0 / fnorm
        self.data.xfrc_applied[bid, 0] = float(fxy[0])
        self.data.xfrc_applied[bid, 1] = float(fxy[1])
        # Slight upward relief while sliding so motion is smooth across tabletop friction
        self.data.xfrc_applied[bid, 2] = 0.14 if ap.steps_left > 4 else 0.0
        # Gentle spin torque
        yaw_err = wrap_pi(ap.target_yaw - cur_yaw)
        tz = float(np.clip(0.08 * yaw_err - 0.008 * wz, -0.05, 0.05))
        self.data.xfrc_applied[bid, 5] = tz

    def force_perturb(
        self,
        block_idx: int,
        target_xy: tuple[float, float],
        dyaw_rad: float = 0.55,
        duration_steps: int = 24,
        kind: str = "drag",
    ) -> None:
        """Schedule a deterministic physics perturbation (for verify_env / scripted demos)."""
        assert self.data is not None
        bid = self._block_body_ids[block_idx]
        cur_yaw = self._block_yaw(bid)
        self._active_perturb = _ActivePerturb(
            body_id=bid,
            letter=self._block_letters[block_idx],
            kind=kind,
            target_xy=np.array(target_xy, dtype=np.float64),
            target_yaw=wrap_pi(cur_yaw + dyaw_rad),
            steps_left=duration_steps,
            total_steps=duration_steps,
        )

    def check_success(self) -> tuple[bool, list[bool]]:
        """Strict §1.7 success criterion on ground-truth MuJoCo state."""
        assert self.data is not None and self.scenario is not None
        word = self.scenario.target_word.upper()
        L = len(word)
        slots = slot_positions(word)
        qpos, _ = self._get_qpos_qvel_14()

        # Check grippers clear of rail blocks
        arms_clear = True
        for a, gi in ((0, 6), (1, 13)):
            if self._arm_tip_z(a) < 0.055 and float(qpos[gi]) < 0.027:
                arms_clear = False
                break

        # Build bipartite assignment cost between blocks matching each slot letter
        big = 1e6
        n_blk = len(self._block_body_ids)
        cost = np.full((L, n_blk), big, dtype=np.float64)
        valid_cell = np.zeros((L, n_blk), dtype=bool)
        for k, ch in enumerate(word):
            sx, sy, _ = slots[k]
            for j, bid in enumerate(self._block_body_ids):
                if self._block_letters[j] != ch:
                    continue
                pos = self.data.xpos[bid]
                v_lin = float(np.linalg.norm(self.data.cvel[bid][3:6]))
                rzz = self._block_rzz(bid)
                xy_err = math.hypot(float(pos[0]) - sx, float(pos[1]) - sy)
                z_err = abs(float(pos[2]) - BLOCK_HALF_H)
                yaw = self._block_yaw(bid)
                if ch in C2_LETTERS:
                    yaw_err = abs(((yaw + math.pi / 2.0) % math.pi) - math.pi / 2.0)
                else:
                    yaw_err = abs(wrap_pi(yaw))
                if (
                    z_err <= 0.0045
                    and rzz >= 0.966
                    and v_lin <= 0.06
                    and xy_err <= 0.015
                    and yaw_err <= 0.24
                ):
                    cost[k, j] = xy_err + 0.05 * yaw_err
                    valid_cell[k, j] = True

        row_ind, col_ind = linear_sum_assignment(cost)
        slots_ok = [False] * L
        matched_blocks: set[int] = set()
        for r, c in zip(row_ind, col_ind):
            if valid_cell[r, c]:
                slots_ok[r] = True
                matched_blocks.add(int(c))

        # Check zero stray distractor/unmatched blocks inside rail zone
        rail_half_x = (0.5 * L + 0.5) * SLOT_DX
        stray = False
        for j, bid in enumerate(self._block_body_ids):
            if j in matched_blocks:
                continue
            pos = self.data.xpos[bid]
            if float(pos[1]) < -0.115 and abs(float(pos[0])) <= rail_half_x:
                stray = True
                break

        success = all(slots_ok) and arms_clear and not stray and (self._active_perturb is None)
        return success, slots_ok

    def step(self, ctrl: np.ndarray) -> tuple[MjObs, bool, dict]:
        """Advance physics by N_SUBSTEPS (0.032 s) using ONLY the 14 joint commands."""
        assert self.model is not None and self.data is not None and self.scenario is not None
        ctrl_arr = np.asarray(ctrl, dtype=np.float64).reshape(14)
        ctrl_arr = np.clip(ctrl_arr, self._ctrl_low, self._ctrl_high)
        self.data.ctrl[:] = ctrl_arr

        self._maybe_trigger_perturb()
        perturb_active = self._active_perturb is not None
        perturb_label = (
            f"{self._active_perturb.kind.upper()} {self._active_perturb.letter}"
            if self._active_perturb is not None
            else ""
        )

        for _ in range(N_SUBSTEPS):
            self._apply_perturb_force()
            mujoco.mj_step(self.model, self.data)

        if self._active_perturb is not None:
            self._active_perturb.steps_left -= 1
            if self._active_perturb.steps_left <= 0:
                self._active_perturb = None
                self.data.xfrc_applied[:] = 0.0
                self.data.mocap_pos[self._perturb_mocap_id] = [0.0, 0.0, -1.0]

        self._step_idx += 1
        success, slots_ok = self.check_success()
        done = success or (self._step_idx >= self.scenario.max_steps)
        obs = self._build_obs()
        info = {
            "success": success,
            "slots_ok": slots_ok,
            "perturb_active": perturb_active,
            "perturb_label": perturb_label,
            "step": self._step_idx,
        }
        return obs, done, info

    # --- Diagnostic helpers strictly for verify_env.py / video overlays ---
    def debug_block_poses(self) -> list[dict]:
        """Private simulator state (NEVER call from policy code!)."""
        assert self.data is not None
        out = []
        for i, bid in enumerate(self._block_body_ids):
            pos = self.data.xpos[bid]
            out.append(
                {
                    "name": self._block_names[i],
                    "letter": self._block_letters[i],
                    "pos": pos.copy(),
                    "yaw": self._block_yaw(bid),
                    "rzz": self._block_rzz(bid),
                }
            )
        return out
