"""INTACT-Zero 4-Color 3D MuJoCo tabletop environment (Blue J, Green E, Red P, Yellow A).

Reuses the exact Dual-Arm 14-DOF robot kinematics, 35 g rigid-body block physics,
actuator ordering ctrl[0..13], check_success() tolerances, and 3D damped-spring
human perturbation dynamics from env_mujoco.py / mjcf_builder.py without modifying them.
"""

from __future__ import annotations

import math
from pathlib import Path

import mujoco
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from .env_mujoco import DualArmMuJoCoEnv, HOME_POS, MjObs, MjScenario, ik
from .mjcf_builder import (
    BASES,
    BLOCK_HALF_H,
    BLOCK_HALF_XY,
    BLOCK_MASS,
    H0,
    L1,
    L2,
    RAIL_Y,
    SLOT_DX,
    BlockSpec,
    _arm_excludes,
    _arm_xml,
    _quat_from_yaw,
)

from .textures import COLOR_TEXTURE_DIR, load_pil_font, resolve_font_path

COLOR_FONT_PATH = resolve_font_path("arialbd")

# Vivid INTACT-Zero 4-color palette: (top_rgb, side_rgba_str, ink_rgb, outline_rgb)
BLOCK_PALETTE: dict[str, tuple[tuple[int, int, int], str, tuple[int, int, int], tuple[int, int, int]]] = {
    "J": ((30, 92, 235),  "0.11 0.30 0.78 1", (250, 252, 255), (14, 42, 128)),   # Vivid Royal Blue
    "E": ((22, 166, 78),  "0.07 0.52 0.25 1", (250, 252, 255), (10, 88, 38)),    # Vivid Emerald Green
    "P": ((222, 34, 52),  "0.72 0.11 0.18 1", (250, 252, 255), (122, 14, 24)),   # Vivid Crimson Red
    "A": ((248, 200, 24), "0.84 0.66 0.08 1", (28, 30, 38),    (168, 128, 8)),   # Vivid Warm Gold
}


def _find_bold_font(target_cap_px: float) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    if not COLOR_FONT_PATH:
        return load_pil_font("arialbd", max(12, int(round(target_cap_px))))
    probe = ImageFont.truetype(COLOR_FONT_PATH, 100)
    tmp = Image.new("L", (200, 200), 255)
    bb = ImageDraw.Draw(tmp).textbbox((0, 0), "H", font=probe)
    h100 = max(bb[3] - bb[1], 1)
    pt = max(12, int(round(100.0 * target_cap_px / h100)))
    return ImageFont.truetype(COLOR_FONT_PATH, pt)


def ensure_color_textures(
    letters: str = "JEPA",
    size: int = 128,
    out_dir: Path = COLOR_TEXTURE_DIR,
    overwrite: bool = False,
) -> dict[str, Path]:
    """Generate (or reuse cached) vivid 128x128 colored letter block textures in out_dir."""
    out_dir.mkdir(parents=True, exist_ok=True)
    mapping: dict[str, Path] = {}
    font = _find_bold_font(size * 0.68)
    for ch in letters.upper():
        out_path = out_dir / f"color_{ch}.png"
        if out_path.exists() and not overwrite:
            mapping[ch] = out_path
            continue
        top_rgb, _, ink_rgb, outline_rgb = BLOCK_PALETTE[ch]
        # Subtle radial/matte studio sheen for realistic block face without hurting segmentation
        yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
        c = 0.5 * (size - 1)
        r = np.hypot((xx - c) / c, (yy - c) / c)
        shade = np.clip(1.04 - 0.07 * (r ** 2), 0.92, 1.04)[..., None]
        bg = np.clip(np.array(top_rgb, np.float32)[None, None, :] * shade, 0, 255).astype(np.uint8)
        img = Image.fromarray(bg, mode="RGB")
        draw = ImageDraw.Draw(img)
        # Subtle bevel border matching block hue
        draw.rectangle([2, 2, size - 3, size - 3], outline=outline_rgb, width=3)
        bbox = draw.textbbox((0, 0), ch, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        tx = (size - tw) / 2.0 - bbox[0]
        ty = (size - th) / 2.0 - bbox[1]
        # Subtle engraved border around glyph + crisp main fill
        draw.text((tx, ty), ch, fill=ink_rgb, font=font, stroke_width=2, stroke_fill=outline_rgb)
        img.save(out_path)
        mapping[ch] = out_path
    return mapping


def build_color_mjcf(blocks: list[BlockSpec], n_slots: int = 4) -> str:
    """Build bright studio-white INTACT-Zero 4-color JEPA MuJoCo MJCF XML."""
    used_letters = sorted({b.letter.upper() for b in blocks})
    tex_assets: list[str] = []
    mat_assets: list[str] = []
    for ch in used_letters:
        fpath = str(COLOR_TEXTURE_DIR / f"color_{ch}.png").replace("\\", "/")
        _, side_rgba, _, _ = BLOCK_PALETTE[ch]
        tex_assets.append(f'    <texture name="ctex_{ch}" type="2d" file="{fpath}"/>')
        mat_assets.append(
            f'    <material name="cmat_{ch}" texture="ctex_{ch}" rgba="1 1 1 1" '
            f'roughness="0.52" specular="0.12"/>'
        )
        mat_assets.append(
            f'    <material name="cside_{ch}" rgba="{side_rgba}" '
            f'roughness="0.50" specular="0.14"/>'
        )

    # Recessed light-gray rail strip & subtle dark slot frame ticks
    rail_half_x = max(0.24, 0.5 * n_slots * SLOT_DX + 0.025)
    slot_markers: list[str] = []
    for k in range(n_slots):
        sx = (k - 0.5 * (n_slots - 1)) * SLOT_DX
        slot_markers.append(
            f'    <geom name="slot_frame_{k}_b" type="box" pos="{sx:.4f} {RAIL_Y - 0.0235:.4f} 0.0004" '
            f'size="0.0235 0.0012 0.0004" rgba="0.34 0.37 0.42 0.95" contype="0" conaffinity="0"/>\n'
            f'    <geom name="slot_frame_{k}_t" type="box" pos="{sx:.4f} {RAIL_Y + 0.0235:.4f} 0.0004" '
            f'size="0.0235 0.0012 0.0004" rgba="0.34 0.37 0.42 0.95" contype="0" conaffinity="0"/>\n'
            f'    <geom name="slot_frame_{k}_l" type="box" pos="{sx - 0.0235:.4f} {RAIL_Y:.4f} 0.0004" '
            f'size="0.0012 0.0235 0.0004" rgba="0.34 0.37 0.42 0.95" contype="0" conaffinity="0"/>\n'
            f'    <geom name="slot_frame_{k}_r" type="box" pos="{sx + 0.0235:.4f} {RAIL_Y:.4f} 0.0004" '
            f'size="0.0012 0.0235 0.0004" rgba="0.34 0.37 0.42 0.95" contype="0" conaffinity="0"/>'
        )
    slot_markers_xml = "\n".join(slot_markers)

    # Colored rigid-body blocks with exact top-face quad mesh (upright/unmirrored UVs)
    s_top = 0.0198
    block_bodies: list[str] = []
    for b in blocks:
        ch = b.letter.upper()
        q_str = _quat_from_yaw(b.yaw)
        block_bodies.append(
            f"""
    <body name="{b.name}" pos="{b.x:.5f} {b.y:.5f} {b.z:.5f}" quat="{q_str}">
      <freejoint name="{b.name}_free"/>
      <geom name="{b.name}_col" type="box" size="{BLOCK_HALF_XY} {BLOCK_HALF_XY} {BLOCK_HALF_H}" mass="{BLOCK_MASS}" material="cside_{ch}" class="block_geom"/>
      <geom name="{b.name}_top" type="mesh" mesh="block_top_quad" pos="0 0 {BLOCK_HALF_H + 0.0002:.5f}" material="cmat_{ch}" mass="0" contype="0" conaffinity="0"/>
    </body>"""
        )
    blocks_xml = "\n".join(block_bodies)

    showcase_xyaxes = "1 0 0 0 0.477554 0.878602"

    return f"""
<mujoco model="intact_zero_color_jepa_14dof">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="0.002" integrator="implicitfast" gravity="0 0 -9.81" cone="elliptic" impratio="5"/>

  <visual>
    <global offwidth="1280" offheight="720"/>
    <quality shadowsize="4096" offsamples="4"/>
    <map znear="0.01" zfar="10"/>
    <headlight diffuse="0.14 0.14 0.15" ambient="0.16 0.16 0.18" specular="0.05 0.05 0.05"/>
    <rgba haze="0.86 0.88 0.91 1"/>
  </visual>

  <default>
    <default class="arm_rev">
      <joint armature="0.015" damping="0.4"/>
    </default>
    <default class="arm_slide">
      <joint armature="0.002" damping="0.4"/>
    </default>
    <default class="arm_geom">
      <geom condim="3" friction="0.6 0.01 0.001" solref="0.01 1.0"/>
    </default>
    <default class="pad_geom">
      <geom condim="4" friction="1.25 0.025 0.006" solref="0.012 1.0" solimp="0.90 0.95 0.002"/>
    </default>
    <default class="block_geom">
      <geom condim="4" friction="0.85 0.015 0.002" solref="0.006 1.0" solimp="0.95 0.99 0.001"/>
    </default>
  </default>

  <asset>
    <texture name="sky" type="skybox" builtin="gradient" rgb1="0.88 0.90 0.93" rgb2="0.76 0.79 0.84" width="256" height="256"/>
    <material name="table_top" rgba="0.78 0.80 0.83 1" roughness="0.74" specular="0.06"/>
    <material name="table_trim" rgba="0.50 0.54 0.60 1" roughness="0.42" specular="0.25"/>
    <material name="rail_mat" rgba="0.69 0.72 0.77 1" roughness="0.80" specular="0.04"/>
    <material name="handoff_mat" rgba="0.71 0.74 0.79 1" roughness="0.78" specular="0.04"/>
    <material name="arm_dark" rgba="0.20 0.22 0.26 1" roughness="0.34" specular="0.32"/>
    <material name="arm_metal" rgba="0.56 0.59 0.64 1" roughness="0.28" specular="0.55"/>
    <material name="cyan_accent" rgba="0.06 0.65 0.91 1" roughness="0.28" specular="0.50"/>
    <material name="orange_accent" rgba="0.98 0.45 0.09 1" roughness="0.28" specular="0.50"/>
    <material name="rubber_pad" rgba="0.10 0.11 0.13 1" roughness="0.90" specular="0.05"/>

    <mesh name="block_top_quad" inertia="shell"
          vertex="{-s_top} {-s_top} 0  {s_top} {-s_top} 0  {s_top} {s_top} 0  {-s_top} {s_top} 0"
          texcoord="0 1  1 1  1 0  0 0"
          face="0 1 2  0 2 3"/>

{chr(10).join(tex_assets)}
{chr(10).join(mat_assets)}
  </asset>

  <worldbody>
    <!-- Clean bright studio 3-point lighting with crisp soft shadows on white tabletop -->
    <light name="key" pos="-0.60 -0.70 1.48" dir="0.34 0.40 -0.85" directional="true" castshadow="true" diffuse="0.54 0.53 0.52" specular="0.18 0.18 0.18"/>
    <light name="fill" pos="0.85 -0.45 1.15" dir="-0.55 0.28 -0.78" directional="true" castshadow="false" diffuse="0.20 0.21 0.23" specular="0.06 0.06 0.06"/>
    <light name="top_even" pos="0 0 1.8" dir="0 0 -1" directional="true" castshadow="false" diffuse="0.14 0.14 0.14" specular="0 0 0"/>

    <!-- Light studio floor & bright off-white tabletop (top surface strictly at z = 0.0) -->
    <geom name="studio_floor" type="plane" pos="0 0 -0.75" size="5 5 0.1" rgba="0.74 0.77 0.81 1" contype="0" conaffinity="0"/>
    <geom name="table_surface" type="box" pos="0 0.06 -0.020" size="0.46 0.32 0.020" material="table_top" condim="4" friction="0.85 0.015 0.002" solref="0.006 1.0"/>
    <geom name="trim_f" type="box" pos="0 -0.264 -0.018" size="0.468 0.004 0.022" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="trim_b" type="box" pos="0 0.384 -0.018" size="0.468 0.004 0.022" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="trim_l" type="box" pos="-0.464 0.06 -0.018" size="0.004 0.324 0.022" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="trim_r" type="box" pos="0.464 0.06 -0.018" size="0.004 0.324 0.022" material="table_trim" contype="0" conaffinity="0"/>

    <!-- Subtle spelling rail strip & slot ticks along y = -0.155 -->
    <geom name="rail_strip" type="box" pos="0 {RAIL_Y:.4f} 0.00015" size="{rail_half_x:.4f} 0.032 0.00015" material="rail_mat" contype="0" conaffinity="0"/>
    <geom name="rail_border_f" type="box" pos="0 {RAIL_Y - 0.032:.4f} 0.0003" size="{rail_half_x:.4f} 0.0012 0.0003" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="rail_border_b" type="box" pos="0 {RAIL_Y + 0.032:.4f} 0.0003" size="{rail_half_x:.4f} 0.0012 0.0003" material="table_trim" contype="0" conaffinity="0"/>
{slot_markers_xml}

    <!-- Subtle Center Handoff Pad indicator at (0.00, +0.04) -->
    <geom name="handoff_pad" type="cylinder" pos="0.0 0.04 0.00015" size="0.036 0.00015" material="handoff_mat" contype="0" conaffinity="0"/>

    <!-- Global Cameras -->
    <camera name="showcase" pos="0.0 -0.88 0.66" xyaxes="{showcase_xyaxes}" fovy="41"/>
    <camera name="overhead" pos="0.0 0.0 1.20" quat="1 0 0 0" fovy="21.557249"/>

    <!-- Translucent amber 3D human perturbation marker (mocap body parked at z=-1 when inactive) -->
    <body name="perturb_marker" mocap="true" pos="0 0 -1.0">
      <geom name="perturb_sphere" type="sphere" pos="0 0 0.052" size="0.020" rgba="0.98 0.35 0.14 0.72" mass="0" contype="0" conaffinity="0"/>
      <geom name="perturb_ring" type="cylinder" pos="0 0 0.0012" size="0.038 0.0012" rgba="0.98 0.45 0.14 0.42" mass="0" contype="0" conaffinity="0"/>
    </body>

    <!-- Dual 6-DOF Arms + Parallel-Jaw Grippers (Left = Cyan, Right = Orange) -->
{_arm_xml("l", BASES[0][0], BASES[0][1], "cyan_accent")}
{_arm_xml("r", BASES[1][0], BASES[1][1], "orange_accent")}

    <!-- 4-Color Letter Blocks -->
{blocks_xml}
  </worldbody>

  <contact>
{_arm_excludes("l")}
{_arm_excludes("r")}
  </contact>

  <equality>
    <joint joint1="l_finger_l" joint2="l_finger_r" polycoef="0 1 0 0 0"/>
    <joint joint1="r_finger_l" joint2="r_finger_r" polycoef="0 1 0 0 0"/>
  </equality>

  <tendon>
    <fixed name="l_split">
      <joint joint="l_finger_l" coef="0.5"/>
      <joint joint="l_finger_r" coef="0.5"/>
    </fixed>
    <fixed name="r_split">
      <joint joint="r_finger_l" coef="0.5"/>
      <joint joint="r_finger_r" coef="0.5"/>
    </fixed>
  </tendon>

  <actuator>
    <position name="a_l_j1" joint="l_j1" kp="180" kv="24" forcerange="-45 45" ctrlrange="-3.1416 3.1416"/>
    <position name="a_l_j2" joint="l_j2" kp="180" kv="24" forcerange="-45 45" ctrlrange="-0.6 1.65"/>
    <position name="a_l_j3" joint="l_j3" kp="180" kv="24" forcerange="-45 45" ctrlrange="0.15 2.95"/>
    <position name="a_l_j4" joint="l_j4" kp="180" kv="24" forcerange="-45 45" ctrlrange="-0.5 2.8"/>
    <position name="a_l_j5" joint="l_j5" kp="90" kv="12" forcerange="-15 15" ctrlrange="-1.57 1.57"/>
    <position name="a_l_j6" joint="l_j6" kp="90" kv="12" forcerange="-15 15" ctrlrange="-3.15 3.15"/>
    <position name="a_l_grip" tendon="l_split" kp="800" kv="25" forcerange="-12 12" ctrlrange="0.004 0.036"/>

    <position name="a_r_j1" joint="r_j1" kp="180" kv="24" forcerange="-45 45" ctrlrange="-3.1416 3.1416"/>
    <position name="a_r_j2" joint="r_j2" kp="180" kv="24" forcerange="-45 45" ctrlrange="-0.6 1.65"/>
    <position name="a_r_j3" joint="r_j3" kp="180" kv="24" forcerange="-45 45" ctrlrange="0.15 2.95"/>
    <position name="a_r_j4" joint="r_j4" kp="180" kv="24" forcerange="-45 45" ctrlrange="-0.5 2.8"/>
    <position name="a_r_j5" joint="r_j5" kp="90" kv="12" forcerange="-15 15" ctrlrange="-1.57 1.57"/>
    <position name="a_r_j6" joint="r_j6" kp="90" kv="12" forcerange="-15 15" ctrlrange="-3.15 3.15"/>
    <position name="a_r_grip" tendon="r_split" kp="800" kv="25" forcerange="-12 12" ctrlrange="0.004 0.036"/>
  </actuator>
</mujoco>
"""


class ColorJepaEnv(DualArmMuJoCoEnv):
    """Dual-Arm 14-DOF MuJoCo environment styled to match INTACT-Zero's 4-color JEPA scene."""

    def __init__(self, ensure_textures: bool = True) -> None:
        super().__init__(ensure_textures=False)
        if ensure_textures:
            ensure_color_textures()

    def reset(self, scenario: MjScenario, custom_blocks: list[BlockSpec] | None = None) -> MjObs:
        ensure_color_textures(letters=scenario.target_word.upper())
        self.scenario = scenario
        self._rng = np.random.default_rng(scenario.seed)
        self._step_idx = 0
        self._perturbs_done = 0
        self._last_perturb_step = -999
        self._active_perturb = None

        specs = custom_blocks if custom_blocks is not None else self._sample_blocks(scenario, self._rng)
        xml = build_color_mjcf(specs, n_slots=len(scenario.target_word))

        self._free_renderers()
        self.model = mujoco.MjModel.from_xml_string(xml)
        self.data = mujoco.MjData(self.model)

        self._ctrl_low = self.model.actuator_ctrlrange[:, 0].copy()
        self._ctrl_high = self.model.actuator_ctrlrange[:, 1].copy()

        qadr_list: list[int] = []
        vadr_list: list[int] = []
        for idx_arm, p in enumerate(("l", "r")):
            for k in range(1, 7):
                jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, f"{p}_j{k}")
                qadr_list.append(int(self.model.jnt_qposadr[jid]))
                vadr_list.append(int(self.model.jnt_dofadr[jid]))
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
        self._block_letters = [s.letter.upper() for s in specs]
        self._block_body_ids = [
            int(mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, s.name)) for s in specs
        ]
        self._block_qadr = []
        self._block_vadr = []
        for s in specs:
            jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, f"{s.name}_free")
            self._block_qadr.append(int(self.model.jnt_qposadr[jid]))
            self._block_vadr.append(int(self.model.jnt_dofadr[jid]))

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

        self.data.mocap_pos[self._perturb_mocap_id] = [0.0, 0.0, -1.0]
        mujoco.mj_forward(self.model, self.data)

        for _ in range(30):
            mujoco.mj_step(self.model, self.data)

        self._r_overhead = mujoco.Renderer(self.model, height=240, width=320)
        self._r_wrist = mujoco.Renderer(self.model, height=64, width=64)
        return self._build_obs()
