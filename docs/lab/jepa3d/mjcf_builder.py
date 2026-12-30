"""Procedural MJCF builder for the Dual-Arm 14-DOF Heuristic-JEPA MuJoCo scene."""

from __future__ import annotations

from dataclasses import dataclass
from .textures import (
    PASTEL_PALETTE,
    PASTEL_TEXTURE_DIR,
    TEXTURE_DIR,
    pastel_texture_path_xml,
    texture_path_xml,
)

# Exact §1.2–§1.3 frozen kinematic & geometry constants
H0 = 0.135
L1 = 0.300
L2 = 0.300
DW = 0.125
Z_WC = 0.041
BASES: tuple[tuple[float, float], tuple[float, float]] = ((-0.25, 0.26), (0.25, 0.26))

BLOCK_HALF_XY = 0.021   # 42 mm x 42 mm
BLOCK_HALF_H = 0.009    # 18 mm tall
BLOCK_MASS = 0.035      # 35 g
RAIL_Y = -0.155
SLOT_DX = 0.052


@dataclass(frozen=True)
class BlockSpec:
    name: str
    letter: str
    font: str
    x: float
    y: float
    yaw: float
    z: float = BLOCK_HALF_H
    color: str = ""  # "" -> classic warm maple; else key in PASTEL_PALETTE


def _arm_xml(prefix: str, bx: float, by: float, accent_mat: str) -> str:
    """Build one 6-DOF Z-Y-Y-Y-X-Z arm + symmetric tendon parallel-jaw gripper."""
    return f"""
    <body name="{prefix}_base" pos="{bx:.4f} {by:.4f} 0.0">
      <geom name="{prefix}_pedestal" type="cylinder" pos="0 0 0.048" size="0.058 0.048" material="arm_dark" class="arm_geom"/>
      <geom name="{prefix}_base_flange" type="cylinder" pos="0 0 0.007" size="0.072 0.007" material="arm_metal" class="arm_geom"/>
      <geom name="{prefix}_base_ring" type="cylinder" pos="0 0 0.098" size="0.054 0.008" material="{accent_mat}" contype="0" conaffinity="0"/>
      <body name="{prefix}_link1" pos="0 0 {H0:.4f}" gravcomp="1">
        <joint name="{prefix}_j1" type="hinge" axis="0 0 1" range="-3.1416 3.1416" class="arm_rev"/>
        <geom name="{prefix}_l1_col" type="cylinder" pos="0 0 -0.015" size="0.038 0.026" material="arm_dark" mass="0.35" class="arm_geom"/>
        <geom name="{prefix}_l1_sh" type="cylinder" pos="0 0 0" quat="0.7071068 0.7071068 0 0" size="0.033 0.038" material="arm_metal" mass="0.15" contype="0" conaffinity="0"/>
        <geom name="{prefix}_j2_ring_a" type="cylinder" pos="0 0.039 0" quat="0.7071068 0.7071068 0 0" size="0.034 0.005" material="{accent_mat}" contype="0" conaffinity="0"/>
        <geom name="{prefix}_j2_ring_b" type="cylinder" pos="0 -0.039 0" quat="0.7071068 0.7071068 0 0" size="0.034 0.005" material="{accent_mat}" contype="0" conaffinity="0"/>
        <body name="{prefix}_link2" pos="0 0 0" gravcomp="1">
          <joint name="{prefix}_j2" type="hinge" axis="0 1 0" range="-0.6 1.65" class="arm_rev"/>
          <geom name="{prefix}_l2_bar" type="capsule" fromto="0 0 0.018 0 0 0.282" size="0.022" material="arm_dark" mass="0.45" class="arm_geom"/>
          <geom name="{prefix}_l2_trim" type="cylinder" pos="0 0 0.150" size="0.0235 0.018" material="arm_metal" contype="0" conaffinity="0"/>
          <body name="{prefix}_link3" pos="0 0 {L1:.4f}" gravcomp="1">
            <joint name="{prefix}_j3" type="hinge" axis="0 1 0" range="0.15 2.95" class="arm_rev"/>
            <geom name="{prefix}_l3_hub" type="cylinder" pos="0 0 0" quat="0.7071068 0.7071068 0 0" size="0.027 0.031" material="arm_metal" mass="0.22" contype="0" conaffinity="0"/>
            <geom name="{prefix}_j3_ring_a" type="cylinder" pos="0 0.032 0" quat="0.7071068 0.7071068 0 0" size="0.028 0.004" material="{accent_mat}" contype="0" conaffinity="0"/>
            <geom name="{prefix}_j3_ring_b" type="cylinder" pos="0 -0.032 0" quat="0.7071068 0.7071068 0 0" size="0.028 0.004" material="{accent_mat}" contype="0" conaffinity="0"/>
            <geom name="{prefix}_l3_bar" type="capsule" fromto="0 0 0.016 0 0 0.284" size="0.018" material="arm_dark" mass="0.32" class="arm_geom"/>
            <body name="{prefix}_link4" pos="0 0 {L2:.4f}" gravcomp="1">
              <joint name="{prefix}_j4" type="hinge" axis="0 1 0" range="-0.5 2.8" class="arm_rev"/>
              <geom name="{prefix}_l4_hub" type="cylinder" pos="0 0 0" quat="0.7071068 0.7071068 0 0" size="0.022 0.025" material="arm_metal" mass="0.14" contype="0" conaffinity="0"/>
              <geom name="{prefix}_j4_ring" type="cylinder" pos="0 0.026 0" quat="0.7071068 0.7071068 0 0" size="0.023 0.0035" material="{accent_mat}" contype="0" conaffinity="0"/>
              <geom name="{prefix}_l4_stem" type="cylinder" pos="0 0 0.018" size="0.017 0.016" material="arm_dark" mass="0.08" class="arm_geom"/>
              <body name="{prefix}_link5" pos="0 0 0.035" gravcomp="1">
                <joint name="{prefix}_j5" type="hinge" axis="1 0 0" range="-1.57 1.57" class="arm_rev"/>
                <geom name="{prefix}_l5_hub" type="cylinder" pos="0 0 0.010" size="0.020 0.011" material="arm_metal" mass="0.08" class="arm_geom"/>
                <geom name="{prefix}_j5_ring" type="cylinder" pos="0 0 0.018" size="0.021 0.003" material="{accent_mat}" contype="0" conaffinity="0"/>
                <body name="{prefix}_link6" pos="0 0 0.025" gravcomp="1">
                  <joint name="{prefix}_j6" type="hinge" axis="0 0 1" range="-3.15 3.15" class="arm_rev"/>
                  <!-- Palm crossbars placed along +Y/-Y and z<=0.020 so wrist cam at z=0.024 has unobstructed downward view -->
                  <geom name="{prefix}_palm_top" type="box" pos="0 0 0.007" size="0.044 0.016 0.007" material="arm_dark" mass="0.09" class="arm_geom"/>
                  <geom name="{prefix}_palm_rail_a" type="box" pos="0 0.014 0.019" size="0.044 0.003 0.006" material="arm_metal" contype="0" conaffinity="0"/>
                  <geom name="{prefix}_palm_rail_b" type="box" pos="0 -0.014 0.019" size="0.044 0.003 0.006" material="arm_metal" contype="0" conaffinity="0"/>
                  <geom name="{prefix}_palm_ring" type="cylinder" pos="0 0 0.001" size="0.019 0.003" material="{accent_mat}" contype="0" conaffinity="0"/>
                  <site name="{prefix}_tip" pos="0 0 0.065" size="0.003" rgba="0 0 0 0"/>
                  <!-- Wrist camera looking straight down (+Z_6 = -Z_world), +X_cam=+X_6, +Y_cam=-Y_6 -->
                  <camera name="wrist_{prefix}" pos="0 0 0.024" euler="3.141592653589793 0 0" fovy="48"/>
                  <!-- Symmetric parallel-jaw fingers: q_grip = exact inner rubber-pad half-opening (meters) -->
                  <body name="{prefix}_finger_l" pos="0 0 0" gravcomp="1">
                    <joint name="{prefix}_finger_l" type="slide" axis="1 0 0" range="0.004 0.036" class="arm_slide"/>
                    <geom name="{prefix}_fl_shank" type="box" pos="0.0035 0 0.040" size="0.0035 0.007 0.018" material="arm_metal" mass="0.025" contype="0" conaffinity="0"/>
                    <geom name="{prefix}_fl_accent" type="box" pos="0.0074 0 0.040" size="0.0008 0.0055 0.014" material="{accent_mat}" contype="0" conaffinity="0"/>
                    <geom name="{prefix}_pad_l" type="box" pos="0.0030 0 0.065" size="0.0030 0.0070 0.0070" material="rubber_pad" mass="0.015" class="pad_geom"/>
                  </body>
                  <body name="{prefix}_finger_r" pos="0 0 0" gravcomp="1">
                    <joint name="{prefix}_finger_r" type="slide" axis="-1 0 0" range="0.004 0.036" class="arm_slide"/>
                    <geom name="{prefix}_fr_shank" type="box" pos="-0.0035 0 0.040" size="0.0035 0.007 0.018" material="arm_metal" mass="0.025" contype="0" conaffinity="0"/>
                    <geom name="{prefix}_fr_accent" type="box" pos="-0.0074 0 0.040" size="0.0008 0.0055 0.014" material="{accent_mat}" contype="0" conaffinity="0"/>
                    <geom name="{prefix}_pad_r" type="box" pos="-0.0030 0 0.065" size="0.0030 0.0070 0.0070" material="rubber_pad" mass="0.015" class="pad_geom"/>
                  </body>
                </body>
              </body>
            </body>
          </body>
        </body>
      </body>
    </body>
"""


def _arm_excludes(prefix: str) -> str:
    pairs = [
        ("base", "link1"),
        ("link1", "link2"),
        ("link2", "link3"),
        ("link3", "link4"),
        ("link4", "link5"),
        ("link5", "link6"),
        ("link6", "finger_l"),
        ("link6", "finger_r"),
        ("finger_l", "finger_r"),
    ]
    return "\n".join(f'    <exclude body1="{prefix}_{a}" body2="{prefix}_{b}"/>' for a, b in pairs)


def _quat_from_yaw(yaw: float) -> str:
    import math
    h = 0.5 * yaw
    return f"{math.cos(h):.8f} 0 0 {math.sin(h):.8f}"


def _lookat_xyaxes(pos: tuple[float, float, float], target: tuple[float, float, float]) -> str:
    """Compute right-handed MuJoCo camera xyaxes string looking from pos to target."""
    import math
    fx, fy, fz = target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]
    fl = math.sqrt(fx * fx + fy * fy + fz * fz)
    fx, fy, fz = fx / fl, fy / fl, fz / fl
    # right = normalize(forward x (0, 0, 1)) = normalize((fy, -fx, 0))
    rl = math.hypot(fy, fx)
    rx, ry, rz = (fy / rl, -fx / rl, 0.0) if rl > 1e-8 else (1.0, 0.0, 0.0)
    # up = right x forward
    ux = ry * fz - rz * fy
    uy = rz * fx - rx * fz
    uz = rx * fy - ry * fx
    return f"{rx:.6f} {ry:.6f} {rz:.6f} {ux:.6f} {uy:.6f} {uz:.6f}"


def build_mjcf(blocks: list[BlockSpec], n_slots: int = 4, visible_slots: int | None = None) -> str:
    """Build complete procedural MJCF XML string for the Dual-Arm 14-DOF scene."""
    n_vis = n_slots if visible_slots is None else min(n_slots, max(1, int(visible_slots)))

    # Deduplicate (color, font, letter) textures needed by this episode
    used_tex = sorted({(b.color, b.font, b.letter) for b in blocks})
    used_pastel_colors = sorted({b.color for b in blocks if b.color})
    tex_assets = []
    mat_assets = []
    for color_name in used_pastel_colors:
        if color_name not in PASTEL_PALETTE:
            raise ValueError(f"Unknown pastel color in BlockSpec: {color_name}")
        r, g, b_ch = PASTEL_PALETTE[color_name]
        sr, sg, sb = r * 0.86 / 255.0, g * 0.86 / 255.0, b_ch * 0.86 / 255.0
        mat_assets.append(
            f'    <material name="mat_side_{color_name}" rgba="{sr:.4f} {sg:.4f} {sb:.4f} 1" '
            f'roughness="0.62" specular="0.08"/>'
        )
    for color_name, font_name, ch in used_tex:
        if color_name:
            tname = f"tex_{color_name}_{font_name}_{ch}"
            mname = f"mat_{color_name}_{font_name}_{ch}"
            fpath = pastel_texture_path_xml(color_name, font_name, ch, PASTEL_TEXTURE_DIR)
        else:
            tname = f"tex_{font_name}_{ch}"
            mname = f"mat_{font_name}_{ch}"
            fpath = texture_path_xml(font_name, ch, TEXTURE_DIR)
        tex_assets.append(f'    <texture name="{tname}" type="2d" file="{fpath}"/>')
        mat_assets.append(
            f'    <material name="{mname}" texture="{tname}" rgba="1 1 1 1" '
            f'roughness="0.62" specular="0.08"/>'
        )

    # Recessed rail strip & subtle slot tick markers for target word length
    rail_half_x = max(0.24, 0.5 * n_slots * SLOT_DX + 0.025)
    slot_markers = []
    for k in range(n_slots):
        if k < n_vis:
            sx = (k - 0.5 * (n_vis - 1)) * SLOT_DX
            sz = 0.0004
        else:
            sx = 0.0
            sz = -1.0
        # Subtle recessed slot outline frame (four thin dark-steel strips)
        slot_markers.append(
            f'    <geom name="slot_frame_{k}_b" type="box" pos="{sx:.4f} {RAIL_Y - 0.0235:.4f} {sz:.4f}" '
            f'size="0.0235 0.0012 0.0004" rgba="0.46 0.50 0.56 0.9" contype="0" conaffinity="0"/>\n'
            f'    <geom name="slot_frame_{k}_t" type="box" pos="{sx:.4f} {RAIL_Y + 0.0235:.4f} {sz:.4f}" '
            f'size="0.0235 0.0012 0.0004" rgba="0.46 0.50 0.56 0.9" contype="0" conaffinity="0"/>\n'
            f'    <geom name="slot_frame_{k}_l" type="box" pos="{sx - 0.0235:.4f} {RAIL_Y:.4f} {sz:.4f}" '
            f'size="0.0012 0.0235 0.0004" rgba="0.46 0.50 0.56 0.9" contype="0" conaffinity="0"/>\n'
            f'    <geom name="slot_frame_{k}_r" type="box" pos="{sx + 0.0235:.4f} {RAIL_Y:.4f} {sz:.4f}" '
            f'size="0.0012 0.0235 0.0004" rgba="0.46 0.50 0.56 0.9" contype="0" conaffinity="0"/>'
        )
    slot_markers_xml = "\n".join(slot_markers)

    # Blocks with explicit top-face quad mesh (guarantees exact upright/unmirrored UVs)
    s_top = 0.0196
    block_bodies = []
    for b in blocks:
        if b.color:
            mname = f"mat_{b.color}_{b.font}_{b.letter}"
            side_mat = f"mat_side_{b.color}"
        else:
            mname = f"mat_{b.font}_{b.letter}"
            side_mat = "maple_side"
        q_str = _quat_from_yaw(b.yaw)
        block_bodies.append(
            f"""
    <body name="{b.name}" pos="{b.x:.5f} {b.y:.5f} {b.z:.5f}" quat="{q_str}">
      <freejoint name="{b.name}_free"/>
      <geom name="{b.name}_col" type="box" size="{BLOCK_HALF_XY} {BLOCK_HALF_XY} {BLOCK_HALF_H}" mass="{BLOCK_MASS}" material="{side_mat}" class="block_geom"/>
      <geom name="{b.name}_top" type="mesh" mesh="block_top_quad" pos="0 0 {BLOCK_HALF_H + 0.0002:.5f}" material="{mname}" mass="0" contype="0" conaffinity="0"/>
    </body>"""
        )
    blocks_xml = "\n".join(block_bodies)

    # Showcase camera exact lookat: pos=(0.0, -0.88, 0.66) -> target=(0.0, 0.04, 0.16)
    # Keeps 100% of BOTH dual-arm elbows AND full tabletop/rail cleanly in frame!
    # Forward = (0, 0.92, -0.50) normalized = (0, 0.878602, -0.477554)
    # Up = Right x Forward = (0, 0.477554, 0.878602)
    showcase_xyaxes = "1 0 0 0 0.477554 0.878602"
    front_rail_xyaxes = _lookat_xyaxes((0.0, -0.64, 0.36), (0.0, -0.05, 0.08))

    xml = f"""
<mujoco model="heuristic_jepa_dual_arm_14dof">
  <compiler angle="radian" autolimits="true"/>
  <option timestep="0.002" integrator="implicitfast" gravity="0 0 -9.81" cone="elliptic" impratio="5"/>

  <visual>
    <global offwidth="1280" offheight="720"/>
    <quality shadowsize="4096" offsamples="4"/>
    <map znear="0.01" zfar="10"/>
    <headlight diffuse="0.12 0.12 0.14" ambient="0.10 0.10 0.12" specular="0.05 0.05 0.05"/>
    <rgba haze="0.10 0.12 0.16 1"/>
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
    <texture name="sky" type="skybox" builtin="gradient" rgb1="0.14 0.16 0.20" rgb2="0.08 0.09 0.12" width="256" height="256"/>
    <material name="table_top" rgba="0.18 0.20 0.24 1" roughness="0.76" specular="0.08"/>
    <material name="table_trim" rgba="0.38 0.42 0.48 1" roughness="0.38" specular="0.35"/>
    <material name="rail_mat" rgba="0.17 0.19 0.23 1" roughness="0.80" specular="0.05"/>
    <material name="handoff_mat" rgba="0.28 0.31 0.36 1" roughness="0.75" specular="0.06"/>
    <material name="maple_side" rgba="0.78 0.68 0.53 1" roughness="0.62" specular="0.08"/>
    <material name="arm_dark" rgba="0.18 0.20 0.24 1" roughness="0.35" specular="0.35"/>
    <material name="arm_metal" rgba="0.48 0.52 0.58 1" roughness="0.28" specular="0.60"/>
    <material name="cyan_accent" rgba="0.06 0.65 0.91 1" roughness="0.28" specular="0.50"/>
    <material name="orange_accent" rgba="0.98 0.45 0.09 1" roughness="0.28" specular="0.50"/>
    <material name="rubber_pad" rgba="0.10 0.11 0.13 1" roughness="0.90" specular="0.05"/>

    <!-- Explicit top-face quad mesh: v=0 maps to PNG top row (+Y), v=1 maps to bottom row (-Y) -->
    <mesh name="block_top_quad" inertia="shell"
          vertex="{-s_top} {-s_top} 0  {s_top} {-s_top} 0  {s_top} {s_top} 0  {-s_top} {s_top} 0"
          texcoord="0 1  1 1  1 0  0 0"
          face="0 1 2  0 2 3"/>

{chr(10).join(tex_assets)}
{chr(10).join(mat_assets)}
  </asset>

  <worldbody>
    <!-- Studio 3-point lighting tuned for rich shadows and crisp warm maple wood (no clipping) -->
    <light name="key" pos="-0.65 -0.75 1.45" dir="0.35 0.42 -0.84" directional="true" castshadow="true" diffuse="0.58 0.57 0.55" specular="0.18 0.18 0.18"/>
    <light name="fill" pos="0.85 -0.45 1.15" dir="-0.55 0.28 -0.78" directional="true" castshadow="false" diffuse="0.20 0.22 0.25" specular="0.06 0.06 0.06"/>
    <light name="top_even" pos="0 0 1.8" dir="0 0 -1" directional="true" castshadow="false" diffuse="0.16 0.16 0.16" specular="0 0 0"/>

    <!-- Studio floor & Tabletop (top surface strictly at z = 0.0) -->
    <geom name="studio_floor" type="plane" pos="0 0 -0.75" size="5 5 0.1" rgba="0.08 0.09 0.12 1" contype="0" conaffinity="0"/>
    <geom name="table_surface" type="box" pos="0 0.06 -0.020" size="0.46 0.32 0.020" material="table_top" condim="4" friction="0.85 0.015 0.002" solref="0.006 1.0"/>
    <!-- Brushed-steel perimeter trim -->
    <geom name="trim_f" type="box" pos="0 -0.264 -0.018" size="0.468 0.004 0.022" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="trim_b" type="box" pos="0 0.384 -0.018" size="0.468 0.004 0.022" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="trim_l" type="box" pos="-0.464 0.06 -0.018" size="0.004 0.324 0.022" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="trim_r" type="box" pos="0.464 0.06 -0.018" size="0.004 0.324 0.022" material="table_trim" contype="0" conaffinity="0"/>

    <!-- Recessed spelling rail visual along y = -0.155 -->
    <geom name="rail_strip" type="box" pos="0 {RAIL_Y:.4f} 0.00015" size="{rail_half_x:.4f} 0.032 0.00015" material="rail_mat" contype="0" conaffinity="0"/>
    <geom name="rail_border_f" type="box" pos="0 {RAIL_Y - 0.032:.4f} 0.0003" size="{rail_half_x:.4f} 0.0012 0.0003" material="table_trim" contype="0" conaffinity="0"/>
    <geom name="rail_border_b" type="box" pos="0 {RAIL_Y + 0.032:.4f} 0.0003" size="{rail_half_x:.4f} 0.0012 0.0003" material="table_trim" contype="0" conaffinity="0"/>
{slot_markers_xml}

    <!-- Subtle Center Handoff Pad indicator at (0.00, +0.04) -->
    <geom name="handoff_pad" type="cylinder" pos="0.0 0.04 0.00015" size="0.036 0.00015" material="handoff_mat" contype="0" conaffinity="0"/>

    <!-- Global Cameras -->
    <camera name="showcase" pos="0.0 -0.88 0.66" xyaxes="{showcase_xyaxes}" fovy="41"/>
    <camera name="front_rail" pos="0.0 -0.64 0.36" xyaxes="{front_rail_xyaxes}" fovy="40"/>
    <camera name="top_studio" pos="0.0 0.0 0.96" quat="1 0 0 0" fovy="38"/>
    <camera name="overhead" pos="0.0 0.0 1.20" quat="1 0 0 0" fovy="21.557249"/>

    <!-- Translucent amber 3D human perturbation marker (mocap body parked at z=-1 when inactive) -->
    <body name="perturb_marker" mocap="true" pos="0 0 -1.0">
      <geom name="perturb_sphere" type="sphere" pos="0 0 0.052" size="0.020" rgba="0.98 0.35 0.18 0.62" mass="0" contype="0" conaffinity="0"/>
      <geom name="perturb_ring" type="cylinder" pos="0 0 0.0012" size="0.038 0.0012" rgba="0.98 0.45 0.18 0.35" mass="0" contype="0" conaffinity="0"/>
    </body>

    <!-- Dual 6-DOF Arms + Parallel-Jaw Grippers (Left = Cyan, Right = Orange) -->
{_arm_xml("l", BASES[0][0], BASES[0][1], "cyan_accent")}
{_arm_xml("r", BASES[1][0], BASES[1][1], "orange_accent")}

    <!-- Wooden Letter Blocks -->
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
    <!-- Exact §1.3 actuator ordering 0..13: [l_j1..l_j6, l_grip, r_j1..r_j6, r_grip] -->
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
    return xml
