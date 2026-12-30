"""Cinema-grade 5-task 3D MuJoCo tabletop robotics arena (INTACT-Zero benchmark).

All 5 manipulation tasks run under genuine 3D rigid-body MuJoCo contact physics,
gravity, and PD joint actuators driven via smooth analytical 5-DOF IK:
  - task_id=0: JEPA Letter Block Placement (align displaced letter block into 4-slot tray)
  - task_id=1: Rubik's Cube Top-Layer 90 deg Rotation (randomized pose; hardcoded coords fail)
  - task_id=2: Precision Marker Insertion (pick tilted marker, straighten & insert into hollow cup)
  - task_id=3: Live Mid-Flight Perturbation Recovery (external horizontal impulse at t=25..45)
  - task_id=4: Precision AirPods Insertion (pick compact earbud & seat into angled case dock)

Observation contract:
  `reset()` and `step(action)` return ONLY a `128x128x3 uint8` workspace camera RGB image
  (`ego_rgb`) with zero privileged simulation state or task_id leaked in the observation.
"""

from __future__ import annotations

import copy
import ctypes
import ctypes.util
import math
import os
import sys
from typing import Any


def _probe_working_linux_egl() -> bool:
    """Return True only if libEGL loads AND at least one EGL device initializes headlessly."""
    for soname in ("libEGL.so.1", ctypes.util.find_library("EGL") or ""):
        if not soname:
            continue
        try:
            egl = ctypes.CDLL(soname)
            egl.eglGetProcAddress.argtypes = [ctypes.c_char_p]
            egl.eglGetProcAddress.restype = ctypes.c_void_p
            q_ptr = egl.eglGetProcAddress(b"eglQueryDevicesEXT")
            p_ptr = egl.eglGetProcAddress(b"eglGetPlatformDisplayEXT")
            if not q_ptr or not p_ptr:
                continue
            query_devs = ctypes.CFUNCTYPE(
                ctypes.c_uint, ctypes.c_int, ctypes.POINTER(ctypes.c_void_p), ctypes.POINTER(ctypes.c_int)
            )(q_ptr)
            get_disp = ctypes.CFUNCTYPE(
                ctypes.c_void_p, ctypes.c_uint, ctypes.c_void_p, ctypes.POINTER(ctypes.c_int)
            )(p_ptr)
            egl.eglInitialize.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int)]
            egl.eglInitialize.restype = ctypes.c_uint
            egl.eglTerminate.argtypes = [ctypes.c_void_p]
            devs = (ctypes.c_void_p * 8)()
            ndev = ctypes.c_int(0)
            if not query_devs(8, devs, ctypes.byref(ndev)) or ndev.value <= 0:
                continue
            for i in range(ndev.value):
                dpy = get_disp(0x313F, devs[i], None)  # EGL_PLATFORM_DEVICE_EXT = 0x313F
                if dpy and egl.eglInitialize(dpy, None, None):
                    egl.eglTerminate(dpy)
                    return True
        except OSError:
            continue
    return False


# Auto-select a working headless offscreen GL backend on Linux before importing mujoco
if (
    sys.platform.startswith("linux")
    and "MUJOCO_GL" not in os.environ
    and not os.environ.get("DISPLAY")
    and not os.environ.get("WAYLAND_DISPLAY")
):
    if _probe_working_linux_egl():
        os.environ["MUJOCO_GL"] = "egl"
    else:
        for _osm in ("libOSMesa.so.8", "libOSMesa.so.6", ctypes.util.find_library("OSMesa") or ""):
            if _osm:
                try:
                    ctypes.CDLL(_osm)
                    os.environ["MUJOCO_GL"] = "osmesa"
                    break
                except OSError:
                    continue
        else:
            os.environ["MUJOCO_GL"] = "egl"

import mujoco
import numpy as np

TASK_NAMES: dict[int, str] = {
    0: "JEPA Letter Block Placement",
    1: "Rubik's Cube Top-Layer 90° Rotation",
    2: "Precision Marker Insertion",
    3: "Live Mid-Flight Perturbation Recovery",
    4: "Precision AirPods Insertion",
}

TASK_SPECS: dict[int, dict[str, str]] = {
    0: {
        "slug": "jepa_letters",
        "name": TASK_NAMES[0],
        "visual_cue": "4-slot dark tray with 3 steel-blue letter blocks, 1 emerald empty slot, and 1 amber-gold block with magenta top bar",
    },
    1: {
        "slug": "rubiks_cube",
        "name": TASK_NAMES[1],
        "visual_cue": "3x3x3 Rubik's cube with red (+y), blue (-y), and yellow center top tiles plus cyan +90 deg target tab",
    },
    2: {
        "slug": "marker_insert",
        "name": TASK_NAMES[2],
        "visual_cue": "Electric-cyan marker with crimson cap resting in tilted saddle and warm-orange hollow cylindrical holder cup",
    },
    3: {
        "slug": "live_perturbation",
        "name": TASK_NAMES[3],
        "visual_cue": "Chartreuse-lime core block knocked mid-reach (t=25..45) toward open table, plus neon-magenta bullseye target pad",
    },
    4: {
        "slug": "airpods_dock",
        "name": TASK_NAMES[4],
        "visual_cue": "Pearl-white open charging case with sapphire-blue angled dock & emerald lid bar, plus AirPod with warm-gold head & coral-crimson stem",
    },
}

# Robot kinematic constants (meters)
BASE_X = 0.0
BASE_Y = -0.38
Z_SHOULDER = 0.25
L1 = 0.36
L2 = 0.34
L_TOOL = 0.095

# Normalized action [-1, 1]^5 -> workspace mapping
WS_X_CENTER = 0.0
WS_X_HALF = 0.22
WS_Y_CENTER = 0.01
WS_Y_HALF = 0.22
WS_Z_MIN = 0.008
WS_Z_MAX = 0.228

# Cartesian slew-rate limits per step (8 physics substeps * 2ms = 16ms per env step)
MAX_POS_STEP = 0.030
MAX_YAW_STEP = 0.36
N_SUBSTEPS = 8

# Per-process caches keyed by PID so multiprocessing workers never share OpenGL contexts
_BASE_MODEL_CACHE: dict[tuple[int, int], mujoco.MjModel] = {}
_RENDERER_CACHE: dict[tuple[int, int, int, int], mujoco.Renderer] = {}


def _angle_diff(a: float, b: float) -> float:
    """Shortest signed angular difference a - b in [-pi, pi]."""
    return (a - b + math.pi) % (2.0 * math.pi) - math.pi


def _quat_from_z_yaw(yaw: float) -> tuple[float, float, float, float]:
    half = 0.5 * yaw
    return (math.cos(half), 0.0, 0.0, math.sin(half))


def _quat_mul(
    q1: tuple[float, float, float, float],
    q2: tuple[float, float, float, float],
) -> tuple[float, float, float, float]:
    w1, x1, y1, z1 = q1
    w2, x2, y2, z2 = q2
    return (
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
    )


def _quat_from_x_pitch(pitch: float) -> tuple[float, float, float, float]:
    half = 0.5 * pitch
    return (math.cos(half), math.sin(half), 0.0, 0.0)


def _body_z_yaw(xmat_9: np.ndarray) -> float:
    """Extract body local +X/+Y heading yaw around world Z from 3x3 rotation matrix."""
    r = xmat_9.reshape(3, 3)
    return math.atan2(float(r[1, 0]), float(r[0, 0]))


def _solve_arm_ik(
    x: float,
    y: float,
    z: float,
    yaw: float,
    prev_q4: float = 0.0,
) -> np.ndarray:
    """Exact closed-form 5-DOF elbow-up IK keeping the gripper vertical (-Z)."""
    dx = x - BASE_X
    dy = max(y - BASE_Y, 0.08)
    r_w = math.hypot(dx, dy)
    q0 = math.atan2(-dx, dy)

    z_w = z + L_TOOL
    dz = z_w - Z_SHOULDER
    max_reach = L1 + L2 - 0.004
    min_reach = abs(L1 - L2) + 0.02
    dist = math.hypot(r_w, dz)
    if dist > max_reach:
        scale = max_reach / dist
        r_w *= scale
        dz *= scale
    elif dist < min_reach:
        scale = min_reach / max(dist, 1e-6)
        r_w *= scale
        dz *= scale

    cos_q2 = (r_w * r_w + dz * dz - L1 * L1 - L2 * L2) / (2.0 * L1 * L2)
    cos_q2 = max(-0.999, min(0.999, cos_q2))
    q2 = math.acos(cos_q2)  # positive = elbow-up configuration
    q1 = math.atan2(r_w, dz) - math.atan2(L2 * math.sin(q2), L1 + L2 * cos_q2)
    q3 = math.pi - q1 - q2

    # Unwrap wrist yaw smoothly around prev_q4 within [-2*pi, 2*pi]
    raw_q4 = yaw - q0
    q4 = prev_q4 + _angle_diff(raw_q4, prev_q4)
    if q4 > 1.95 * math.pi:
        q4 -= 2.0 * math.pi
    elif q4 < -1.95 * math.pi:
        q4 += 2.0 * math.pi

    return np.array([q0, q1, q2, q3, q4], dtype=np.float64)


def _letter_geoms_xml(letter: str, prefix: str, z_top: float = 0.0145) -> str:
    """Crisp 3D white embossed block-letter bar geoms on top of a 3.2cm letter block."""
    c = "0.95 0.97 1.0 1"
    h = 0.0014
    bars: list[tuple[float, float, float, float]] = []
    if letter == "J":
        bars = [
            (0.0, 0.0075, 0.0075, 0.0018),
            (0.0032, -0.0005, 0.0020, 0.0080),
            (-0.0015, -0.0078, 0.0055, 0.0018),
            (-0.0055, -0.0048, 0.0018, 0.0035),
        ]
    elif letter == "E":
        bars = [
            (-0.0052, 0.0, 0.0020, 0.0088),
            (0.0005, 0.0070, 0.0062, 0.0018),
            (-0.0005, 0.0, 0.0050, 0.0017),
            (0.0005, -0.0070, 0.0062, 0.0018),
        ]
    elif letter == "P":
        bars = [
            (-0.0052, 0.0, 0.0020, 0.0088),
            (0.0002, 0.0070, 0.0058, 0.0018),
            (0.0002, 0.0005, 0.0058, 0.0018),
            (0.0048, 0.0038, 0.0018, 0.0042),
        ]
    else:  # "A"
        bars = [
            (-0.0050, -0.0008, 0.0019, 0.0082),
            (0.0050, -0.0008, 0.0019, 0.0082),
            (0.0, 0.0070, 0.0062, 0.0018),
            (0.0, -0.0005, 0.0050, 0.0017),
        ]
    lines = []
    for idx, (bx, by, sx, sy) in enumerate(bars):
        lines.append(
            f'<geom name="{prefix}_lbl_{idx}" type="box" pos="{bx:.4f} {by:.4f} {z_top:.4f}" '
            f'size="{sx:.4f} {sy:.4f} {h:.4f}" rgba="{c}" contype="0" conaffinity="0"/>'
        )
    return "\n".join(lines)


def _hollow_ring_geoms_xml(
    prefix: str,
    n_seg: int,
    radius: float,
    half_thick: float,
    half_height: float,
    z_center: float,
    rgba: str,
    friction: str = "0.25 0.01 0.005",
    flare_angle: float = 0.0,
) -> str:
    """Construct a genuinely hollow 3D cylindrical shell from N radial convex wall boxes."""
    seg_half_width = radius * math.tan(math.pi / n_seg) * 1.06
    lines = []
    for i in range(n_seg):
        theta = (2.0 * math.pi * i) / n_seg
        cx = radius * math.cos(theta)
        cy = radius * math.sin(theta)
        # Local +X points radially outward; flare_angle tilts around local Y
        lines.append(
            f'<geom name="{prefix}_{i}" type="box" '
            f'pos="{cx:.5f} {cy:.5f} {z_center:.5f}" '
            f'euler="0 {flare_angle:.4f} {math.degrees(theta):.2f}" '
            f'size="{half_thick:.5f} {seg_half_width:.5f} {half_height:.5f}" '
            f'rgba="{rgba}" friction="{friction}" condim="4"/>'
        )
    return "\n".join(lines)


def _common_header_and_robot_xml() -> tuple[str, str]:
    """Shared studio visual header, dark-obsidian tabletop, cameras, and 5-DOF arm XML."""
    header = """
  <compiler angle="degree" autolimits="true"/>
  <option timestep="0.002" integrator="implicitfast" cone="elliptic" impratio="12" gravity="0 0 -9.81"/>

  <visual>
    <headlight ambient="0.26 0.28 0.31" diffuse="0.12 0.12 0.14" specular="0 0 0"/>
    <global offwidth="1280" offheight="720"/>
    <quality shadowsize="2048" offsamples="4"/>
    <map znear="0.01" zfar="8.0" shadowscale="0.7"/>
  </visual>

  <default>
    <geom solref="0.006 1.0" solimp="0.93 0.98 0.001" margin="0.0" material="mat_matte"/>
  </default>

  <asset>
    <material name="mat_matte" specular="0.06" shininess="0.20"/>
    <texture name="skybox" type="skybox" builtin="gradient" rgb1="0.05 0.07 0.11" rgb2="0.01 0.015 0.028" width="512" height="512"/>
    <texture name="slate_grid" type="2d" builtin="checker" rgb1="0.064 0.074 0.096" rgb2="0.076 0.088 0.114" mark="edge" markrgb="0.115 0.138 0.178" width="512" height="512"/>
    <material name="mat_table" texture="slate_grid" texrepeat="12 12" texuniform="true" reflectance="0.11" specular="0.38" shininess="0.72"/>
    <material name="mat_frame" rgba="0.10 0.12 0.16 1" specular="0.65" shininess="0.80"/>
    <material name="mat_titanium" rgba="0.16 0.18 0.23 1" specular="0.75" shininess="0.85"/>
    <material name="mat_arm_silver" rgba="0.29 0.32 0.38 1" specular="0.80" shininess="0.85"/>
    <material name="mat_finger_pad" rgba="0.13 0.15 0.19 1" specular="0.20" shininess="0.30"/>
    <material name="mat_gloss_white" rgba="0.93 0.95 0.98 1" specular="0.85" shininess="0.92"/>
  </asset>
"""
    world_prefix = """
    <!-- Studio 3-point cinema lighting: wide softbox key + cool cyan rim + uniform diffuse overhead fill -->
    <light name="key_light" pos="0.46 -0.54 1.25" dir="-0.32 0.38 -0.87" diffuse="0.72 0.70 0.67" specular="0.42 0.40 0.38" castshadow="true" cutoff="125" exponent="1.2"/>
    <light name="rim_cyan" pos="-0.56 0.52 0.95" dir="0.46 -0.42 -0.78" diffuse="0.14 0.26 0.38" specular="0.30 0.58 0.82" castshadow="false"/>
    <light name="fill_top" pos="0.0 0.02 1.45" dir="0 0 -1" diffuse="0.48 0.48 0.50" specular="0 0 0" castshadow="false"/>

    <!-- Calibrated workspace RGB observation camera (128x128) + 3 high-res cinema cameras -->
    <!-- Front-3/4 cinema cameras look across vivid foreground objects directly toward the articulated titanium robot arm -->
    <camera name="ego_rgb" pos="0.0 0.01 0.88" xyaxes="1 0 0 0 1 0" fovy="28"/>
    <camera name="hero_cam" pos="0.44 0.36 0.34" xyaxes="-0.6823 0.7311 0.0000 -0.2703 -0.2523 0.9291" fovy="43"/>
    <camera name="side_cam" pos="-0.47 0.04 0.27" xyaxes="-0.1881 -0.9822 0.0000 0.3373 -0.0646 0.9392" fovy="39"/>
    <camera name="closeup_cam" pos="0.29 0.25 0.235" xyaxes="-0.6752 0.7377 0.0000 -0.2929 -0.2681 0.9178" fovy="41"/>

    <!-- Dark obsidian slate tabletop & studio perimeter rails (outside ego_rgb FOV) -->
    <geom name="tabletop" type="plane" pos="0 0 0" size="0.9 0.9 0.05" material="mat_table" friction="1.1 0.03 0.01" condim="4"/>
    <geom name="rail_left" type="box" pos="-0.275 0.01 0.008" size="0.014 0.30 0.008" material="mat_frame" contype="0" conaffinity="0"/>
    <geom name="rail_right" type="box" pos="0.275 0.01 0.008" size="0.014 0.30 0.008" material="mat_frame" contype="0" conaffinity="0"/>
    <geom name="rail_front" type="box" pos="0.0 0.295 0.008" size="0.29 0.014 0.008" material="mat_frame" contype="0" conaffinity="0"/>
    <geom name="rail_led_l" type="box" pos="-0.261 0.01 0.014" size="0.0018 0.27 0.0018" rgba="0.10 0.72 0.92 0.85" contype="0" conaffinity="0"/>
    <geom name="rail_led_r" type="box" pos="0.261 0.01 0.014" size="0.0018 0.27 0.0018" rgba="0.10 0.72 0.92 0.85" contype="0" conaffinity="0"/>

    <!-- 5-DOF Articulated Brushed-Titanium Robot Arm + Parallel Silicone V-Groove Gripper -->
    <body name="arm_base" pos="0.0 -0.38 0.0">
      <geom name="pedestal_foot" type="cylinder" pos="0 0 0.025" size="0.068 0.025" material="mat_titanium" contype="0" conaffinity="0"/>
      <geom name="pedestal_ring" type="cylinder" pos="0 0 0.052" size="0.058 0.004" rgba="0.10 0.75 0.95 1" contype="0" conaffinity="0"/>
      <geom name="pedestal_col" type="cylinder" pos="0 0 0.135" size="0.048 0.085" material="mat_titanium" contype="0" conaffinity="0"/>

      <body name="turret" pos="0 0 0.25">
        <joint name="j_pan" type="hinge" axis="0 0 1" range="-145 145" damping="6.0" armature="0.04"/>
        <geom name="turret_hub" type="cylinder" pos="0 0 -0.01" size="0.050 0.032" material="mat_arm_silver" contype="0" conaffinity="0"/>
        <geom name="shoulder_yoke" type="capsule" fromto="-0.048 0 0 0.048 0 0" size="0.030" material="mat_titanium" contype="0" conaffinity="0"/>

        <body name="upper_arm" pos="0 0 0">
          <joint name="j_shoulder" type="hinge" axis="-1 0 0" range="-35 145" damping="8.0" armature="0.05"/>
          <geom name="ua_spar_l" type="capsule" fromto="-0.030 0 0 -0.024 0 0.36" size="0.017" material="mat_arm_silver" contype="0" conaffinity="0"/>
          <geom name="ua_spar_r" type="capsule" fromto="0.030 0 0 0.024 0 0.36" size="0.017" material="mat_arm_silver" contype="0" conaffinity="0"/>
          <geom name="ua_bridge" type="box" pos="0 0 0.18" size="0.026 0.012 0.05" material="mat_titanium" contype="0" conaffinity="0"/>

          <body name="forearm" pos="0 0 0.36">
            <joint name="j_elbow" type="hinge" axis="-1 0 0" range="5 165" damping="6.0" armature="0.035"/>
            <geom name="elbow_hub" type="capsule" fromto="-0.036 0 0 0.036 0 0" size="0.024" material="mat_titanium" contype="0" conaffinity="0"/>
            <geom name="fa_tube" type="capsule" fromto="0 0 0 0 0 0.34" size="0.019" material="mat_arm_silver" contype="0" conaffinity="0"/>

            <body name="wrist_pitch_link" pos="0 0 0.34">
              <joint name="j_wrist_pitch" type="hinge" axis="-1 0 0" range="-140 160" damping="3.0" armature="0.015"/>
              <geom name="wp_hub" type="capsule" fromto="-0.024 0 0 0.024 0 0" size="0.018" material="mat_titanium" contype="0" conaffinity="0"/>

              <body name="gripper_base" pos="0 0 0">
                <!-- Local Z points down when q1+q2+q3 = pi; axis 0 0 -1 rotates around world +Z -->
                <joint name="j_wrist_yaw" type="hinge" axis="0 0 -1" range="-360 360" damping="1.5" armature="0.008"/>
                <geom name="wrist_neck" type="cylinder" pos="0 0 0.026" size="0.016 0.022" material="mat_titanium" contype="0" conaffinity="0"/>
                <geom name="palm_bar" type="box" pos="0 0 0.053" size="0.048 0.014 0.009" material="mat_arm_silver"/>
                <site name="ee_site" pos="0 0 0.095" size="0.004" rgba="0 0 0 0"/>

                <!-- Left parallel finger (-X side, slides inward toward 0; opens up to 4.2cm = 8.4cm total span) -->
                <body name="finger_left" pos="0 0 0.095">
                  <joint name="j_finger_l" type="slide" axis="-1 0 0" range="-0.004 0.043" damping="4.5" armature="0.004"/>
                  <geom name="fl_shank" type="box" pos="-0.007 0 -0.022" size="0.0045 0.010 0.014" material="mat_titanium"/>
                  <!-- Contoured high-friction vertical V-groove silicone contact pads -->
                  <geom name="fl_pad_mid" type="box" pos="-0.0032 0 0.0" size="0.0032 0.011 0.017" material="mat_finger_pad" friction="2.6 0.08 0.03" condim="4" solref="0.005 1.0" solimp="0.95 0.99 0.001"/>
                  <geom name="fl_lip_f" type="box" pos="-0.0016 0.0095 0.0" size="0.0020 0.0022 0.016" material="mat_finger_pad" friction="2.6 0.08 0.03" condim="4"/>
                  <geom name="fl_lip_b" type="box" pos="-0.0016 -0.0095 0.0" size="0.0020 0.0022 0.016" material="mat_finger_pad" friction="2.6 0.08 0.03" condim="4"/>
                </body>

                <!-- Right parallel finger (+X side, slides inward toward 0) -->
                <body name="finger_right" pos="0 0 0.095">
                  <joint name="j_finger_r" type="slide" axis="1 0 0" range="-0.004 0.043" damping="4.5" armature="0.004"/>
                  <geom name="fr_shank" type="box" pos="0.007 0 -0.022" size="0.0045 0.010 0.014" material="mat_titanium"/>
                  <geom name="fr_pad_mid" type="box" pos="0.0032 0 0.0" size="0.0032 0.011 0.017" material="mat_finger_pad" friction="2.6 0.08 0.03" condim="4" solref="0.005 1.0" solimp="0.95 0.99 0.001"/>
                  <geom name="fr_lip_f" type="box" pos="0.0016 0.0095 0.0" size="0.0020 0.0022 0.016" material="mat_finger_pad" friction="2.6 0.08 0.03" condim="4"/>
                  <geom name="fr_lip_b" type="box" pos="0.0016 -0.0095 0.0" size="0.0020 0.0022 0.016" material="mat_finger_pad" friction="2.6 0.08 0.03" condim="4"/>
                </body>
              </body>
            </body>
          </body>
        </body>
      </body>
    </body>
"""
    return header, world_prefix


def _actuators_xml(task_id: int = 0) -> str:
    extra = ""
    if task_id == 3:
        extra = '\n    <position name="act_striker" joint="j_striker_slide" kp="960" kv="56" forcerange="-185 185"/>'
    return f"""
  <actuator>
    <position name="act_pan" joint="j_pan" kp="280" kv="26" forcerange="-120 120"/>
    <position name="act_shoulder" joint="j_shoulder" kp="360" kv="34" forcerange="-160 160"/>
    <position name="act_elbow" joint="j_elbow" kp="300" kv="28" forcerange="-140 140"/>
    <position name="act_wrist_pitch" joint="j_wrist_pitch" kp="150" kv="14" forcerange="-70 70"/>
    <position name="act_wrist_yaw" joint="j_wrist_yaw" kp="90" kv="8" forcerange="-45 45"/>
    <position name="act_finger_l" joint="j_finger_l" kp="240" kv="18" forcerange="-32 32"/>
    <position name="act_finger_r" joint="j_finger_r" kp="240" kv="18" forcerange="-32 32"/>{extra}
  </actuator>
"""


def _build_task_xml(task_id: int) -> str:
    header, world_prefix = _common_header_and_robot_xml()
    actuators = _actuators_xml(task_id)

    if task_id == 0:
        # Task 0: 4-slot JEPA Letter Tray + 3 seated blocks + 1 emerald target slot + 1 displaced amber block
        # Tray has 4 pockets centered at local x = [-0.0675, -0.0225, +0.0225, +0.0675], pocket width = 0.041m
        dividers = []
        for dx in (-0.090, -0.045, 0.0, 0.045, 0.090):
            dividers.append(
                f'<geom name="tray_div_{len(dividers)}" type="box" pos="{dx:.4f} 0 0.0075" '
                f'size="0.0016 0.024 0.0055" rgba="0.16 0.19 0.25 1" friction="0.10 0.01 0.005"/>'
            )
        seated_xml = []
        for idx, ltr in enumerate(("J", "E", "P")):
            seated_xml.append(
                f"""
    <body name="seated_block_{idx}" pos="0 0 0.018">
      <freejoint name="fj_seated_{idx}"/>
      <geom name="sb_geom_{idx}" type="box" size="0.0155 0.0155 0.0135" rgba="0.16 0.48 0.72 1" mass="0.08"/>
      {_letter_geoms_xml(ltr, f"sb_{idx}", z_top=0.0140)}
    </body>"""
            )
        task_world = f"""
    <body name="jepa_tray" pos="0.0 0.09 0.0">
      <freejoint name="fj_tray"/>
      <geom name="tray_base" type="box" pos="0 0 0.002" size="0.094 0.027 0.002" rgba="0.11 0.13 0.18 1" mass="2.4" friction="2.5 0.05 0.02"/>
      <geom name="tray_wall_n" type="box" pos="0 0.0255 0.008" size="0.094 0.0022 0.006" rgba="0.16 0.19 0.25 1" friction="0.25 0.01 0.005"/>
      <geom name="tray_wall_s" type="box" pos="0 -0.0255 0.008" size="0.094 0.0022 0.006" rgba="0.16 0.19 0.25 1" friction="0.25 0.01 0.005"/>
      {"".join(dividers)}
      <!-- Target slot pad moved dynamically via slide joint along tray X so any of the 4 slots can be empty -->
      <body name="target_slot_marker" pos="0.0675 0 0.0042">
        <joint name="j_slot_x" type="slide" axis="1 0 0" range="-0.14 0.01" damping="50"/>
        <geom name="slot_emerald_pad" type="box" pos="0 0 0" size="0.0185 0.0195 0.0008" rgba="0.06 0.94 0.44 1" contype="0" conaffinity="0"/>
        <!-- Magenta alignment tick on +local_y rim matches the active block's magenta top strip -->
        <geom name="slot_top_tick" type="box" pos="0 0.0245 0.0086" size="0.011 0.0028 0.0012" rgba="0.98 0.14 0.56 1" contype="0" conaffinity="0"/>
      </body>
    </body>
    {"".join(seated_xml)}
    <body name="active_letter_block" pos="0.0 -0.07 0.016">
      <freejoint name="fj_active_block"/>
      <geom name="active_block_geom" type="box" size="0.0155 0.0155 0.0135" rgba="0.98 0.68 0.10 1" mass="0.048" friction="1.8 0.05 0.02" condim="4"/>
      <!-- High-contrast magenta orientation strip along +local_y edge -->
      <geom name="active_orient_bar" type="box" pos="0 0.0118 0.0139" size="0.0142 0.0036 0.0010" rgba="0.98 0.14 0.56 1" contype="0" conaffinity="0"/>
      {_letter_geoms_xml("A", "ab", z_top=0.0140)}
    </body>
"""

    elif task_id == 1:
        # Task 1: Authentic 3x3x3 Rubik's Cube with weighted rubber vise cradle & rotating top layer hinge
        tiles = []
        offsets = (-0.0165, 0.0, 0.0165)
        for r_idx, ty in enumerate(offsets):
            for c_idx, tx in enumerate(offsets):
                if r_idx == 2:
                    col = "0.96 0.16 0.20 1"  # +local_y row: vivid Red
                elif r_idx == 0:
                    col = "0.12 0.44 0.98 1"  # -local_y row: vivid Blue
                else:
                    col = "0.98 0.88 0.12 1"  # middle row: vivid Yellow
                tiles.append(
                    f'<geom name="tile_top_{r_idx}_{c_idx}" type="box" '
                    f'pos="{tx:.4f} {ty:.4f} 0.0112" size="0.0068 0.0068 0.0008" '
                    f'rgba="{col}" contype="0" conaffinity="0"/>'
                )
        # 3x3 side sticker tiles (Green, Orange, White, Teal-Green) so top Red/Yellow/Blue never suffer perspective bleed!
        side_faces = [
            (0.0242, 0.0, True, "0.12 0.78 0.34 1"),
            (-0.0242, 0.0, True, "0.94 0.50 0.10 1"),
            (0.0, 0.0242, False, "0.82 0.85 0.90 1"),
            (0.0, -0.0242, False, "0.14 0.72 0.65 1"),
        ]
        top_side_tiles = []
        base_side_tiles = []
        for f_idx, (fx, fy, normal_x, sc) in enumerate(side_faces):
            for c_i, tang in enumerate(offsets):
                px = fx if normal_x else tang
                py = tang if normal_x else fy
                sx = "0.0008 0.0068 0.0068" if normal_x else "0.0068 0.0008 0.0068"
                top_side_tiles.append(
                    f'<geom name="ts_{f_idx}_{c_i}" type="box" pos="{px:.4f} {py:.4f} 0.001" size="{sx}" rgba="{sc}" contype="0" conaffinity="0"/>'
                )
                for r_z, bz in enumerate((0.0145, 0.0310)):
                    base_side_tiles.append(
                        f'<geom name="bs_{f_idx}_{c_i}_{r_z}" type="box" pos="{px:.4f} {py:.4f} {bz:.4f}" size="{sx}" rgba="{sc}" contype="0" conaffinity="0"/>'
                    )
        side_xml = "\n".join(top_side_tiles)
        base_side_xml = "\n".join(base_side_tiles)
        task_world = f"""
    <body name="rubiks_base" pos="0.0 0.02 0.0">
      <freejoint name="fj_rubiks"/>
      <!-- Heavy rubberized desktop cube vise cradle anchoring bottom 2 layers under real friction -->
      <geom name="cradle_plate" type="box" pos="0 0 0.004" size="0.035 0.035 0.004" rgba="0.13 0.15 0.20 1" mass="2.8" friction="2.8 0.08 0.04" condim="4"/>
      <geom name="cradle_target_tab" type="box" pos="0.042 0 0.003" size="0.008 0.006 0.002" rgba="0.08 0.92 0.88 1" contype="0" conaffinity="0"/>
      <geom name="cube_lower_core" type="box" pos="0 0 0.023" size="0.0238 0.0238 0.017" rgba="0.08 0.09 0.11 1" mass="0.25"/>
      {base_side_xml}
      <!-- Rotating top layer (+90 deg CCW around +Z) -->
      <body name="rubiks_top" pos="0 0 0.051">
        <joint name="j_cube_top" type="hinge" axis="0 0 1" range="-190 190" damping="0.045" frictionloss="0.022" armature="0.0005"/>
        <geom name="cube_top_core" type="box" pos="0 0 0" size="0.0236 0.0236 0.0108" rgba="0.09 0.10 0.12 1" mass="0.055" friction="2.5 0.06 0.02" condim="4"/>
        {side_xml}
        {"".join(tiles)}
      </body>
    </body>
"""

    elif task_id == 2:
        # Task 2: Tilted Electric-Cyan Marker w/ Crimson Cap + Hollow Cylindrical Warm-Orange Holder Cup
        cup_walls = _hollow_ring_geoms_xml(
            prefix="cup_wall",
            n_seg=24,
            radius=0.0245,
            half_thick=0.0024,
            half_height=0.029,
            z_center=0.030,
            rgba="0.96 0.50 0.10 1",
            friction="0.16 0.01 0.005",
        )
        cup_flare = _hollow_ring_geoms_xml(
            prefix="cup_lip",
            n_seg=24,
            radius=0.0260,
            half_thick=0.0020,
            half_height=0.0025,
            z_center=0.0595,
            rgba="1.0 0.66 0.18 1",
            friction="0.12 0.01 0.005",
            flare_angle=16.0,
        )
        task_world = f"""
    <!-- Low-profile dark pen pickup saddle propping marker at ~26 deg off vertical -->
    <body name="marker_saddle" pos="-0.08 -0.04 0.0">
      <freejoint name="fj_saddle"/>
      <geom name="saddle_base" type="box" pos="0 0 0.003" size="0.022 0.028 0.003" rgba="0.12 0.14 0.18 1" mass="1.8" friction="2.5 0.05 0.02"/>
      <geom name="saddle_back_stop" type="box" pos="0 -0.016 0.011" size="0.016 0.003 0.006" rgba="0.15 0.17 0.22 1" friction="0.4 0.01 0.005"/>
      <geom name="saddle_ heel_l" type="box" pos="-0.012 -0.006 0.011" size="0.003 0.010 0.006" rgba="0.15 0.17 0.22 1" friction="0.4 0.01 0.005"/>
      <geom name="saddle_heel_r" type="box" pos="0.012 -0.006 0.011" size="0.003 0.010 0.006" rgba="0.15 0.17 0.22 1" friction="0.4 0.01 0.005"/>
      <geom name="saddle_prop" type="box" pos="0 0.011 0.019" size="0.014 0.003 0.013" rgba="0.16 0.19 0.24 1" friction="0.25 0.01 0.005"/>
      <geom name="saddle_guide_l" type="box" pos="-0.012 0.011 0.026" size="0.0025 0.005 0.008" rgba="0.16 0.19 0.24 1" friction="0.20 0.01 0.005"/>
      <geom name="saddle_guide_r" type="box" pos="0.012 0.011 0.026" size="0.0025 0.005 0.008" rgba="0.16 0.19 0.24 1" friction="0.20 0.01 0.005"/>
    </body>

    <!-- Hollow Cylindrical Holder Cup -->
    <body name="holder_cup" pos="0.08 0.06 0.0">
      <freejoint name="fj_cup"/>
      <geom name="cup_floor" type="cylinder" pos="0 0 0.003" size="0.027 0.003" rgba="0.10 0.11 0.15 1" mass="2.2" friction="2.5 0.05 0.02"/>
      <geom name="cup_inner_dark" type="cylinder" pos="0 0 0.0065" size="0.021 0.0006" rgba="0.04 0.05 0.07 1" contype="0" conaffinity="0"/>
      {cup_walls}
      {cup_flare}
    </body>

    <!-- Precision Whiteboard Marker (8.4cm tall: electric-cyan barrel + crimson-red cap) -->
    <body name="marker" pos="-0.08 -0.04 0.055">
      <freejoint name="fj_marker"/>
      <geom name="marker_barrel" type="capsule" fromto="0 0 -0.036 0 0 0.014" size="0.0088" rgba="0.06 0.86 0.98 1" mass="0.032" friction="2.2 0.06 0.02" condim="4"/>
      <geom name="marker_cap" type="cylinder" pos="0 0 0.028" size="0.0098 0.013" rgba="0.96 0.16 0.24 1" mass="0.012" friction="2.4 0.06 0.02" condim="4"/>
      <geom name="marker_top_dot" type="cylinder" pos="0 0 0.0415" size="0.0045 0.0008" rgba="0.96 0.98 1.0 1" contype="0" conaffinity="0"/>
    </body>
"""

    elif task_id == 3:
        # Task 3: Live Mid-Flight Perturbation Recovery with Visible Physical Crimson Striker Ram!
        pad_rim = _hollow_ring_geoms_xml(
            prefix="pad_lip",
            n_seg=16,
            radius=0.034,
            half_thick=0.0022,
            half_height=0.0022,
            z_center=0.0025,
            rgba="0.90 0.18 0.96 1",
            friction="0.8 0.02 0.01",
        )
        task_world = f"""
    <body name="target_pad" pos="0.09 0.07 0.0">
      <freejoint name="fj_pad"/>
      <geom name="pad_base" type="cylinder" pos="0 0 0.0012" size="0.036 0.0012" rgba="0.86 0.16 0.94 1" mass="2.0" friction="2.5 0.05 0.02"/>
      <geom name="pad_mid_ring" type="cylinder" pos="0 0 0.0026" size="0.023 0.0005" rgba="0.10 0.08 0.15 1" contype="0" conaffinity="0"/>
      <geom name="pad_bullseye" type="cylinder" pos="0 0 0.0032" size="0.011 0.0005" rgba="0.96 0.32 1.0 1" contype="0" conaffinity="0"/>
      {pad_rim}
    </body>

    <!-- Visible Bright Crimson Pneumatic Striker Ram (collides ONLY with perturb_block via bitmask 2) -->
    <body name="striker_pivot" pos="0 0 0">
      <inertial pos="0 0 0" mass="1.0" diaginertia="0.01 0.01 0.01"/>
      <joint name="j_striker_x" type="slide" axis="1 0 0" range="-0.35 0.35" damping="800"/>
      <joint name="j_striker_y" type="slide" axis="0 1 0" range="-0.35 0.35" damping="800"/>
      <joint name="j_striker_yaw" type="hinge" axis="0 0 1" range="-360 360" damping="800"/>
      <body name="striker_ram" pos="0 0 0">
        <joint name="j_striker_slide" type="slide" axis="1 0 0" range="-0.48 0.25" damping="22.0" armature="0.03"/>
        <geom name="striker_head" type="cylinder" pos="0 0 0.023" size="0.021 0.020" rgba="0.99 0.10 0.18 1" mass="0.46" friction="0.12 0.01 0.005" solref="0.005 0.90" contype="2" conaffinity="2"/>
        <geom name="striker_cap_ring" type="cylinder" pos="0 0 0.0435" size="0.017 0.0012" rgba="1.0 0.94 0.94 1" contype="0" conaffinity="0"/>
        <geom name="striker_rod" type="capsule" fromto="-0.24 0 0.023 -0.02 0 0.023" size="0.009" rgba="0.90 0.12 0.20 1" contype="0" conaffinity="0"/>
      </body>
    </body>

    <body name="perturb_block" pos="-0.07 -0.05 0.016">
      <freejoint name="fj_perturb_block"/>
      <!-- Bitmask contype=3 conaffinity=3 collides with table/pad/gripper (1) AND crimson striker ram (2)! -->
      <geom name="pblock_core" type="box" size="0.016 0.016 0.015" rgba="0.52 0.98 0.12 1" mass="0.060" friction="0.98 0.05 0.02" condim="4" contype="3" conaffinity="3"/>
      <geom name="pblock_grip_l" type="box" pos="-0.0156 0 0.003" size="0.0008 0.013 0.010" rgba="0.44 0.88 0.10 1" friction="2.4 0.06 0.02" condim="4" contype="1" conaffinity="1"/>
      <geom name="pblock_grip_r" type="box" pos="0.0156 0 0.003" size="0.0008 0.013 0.010" rgba="0.44 0.88 0.10 1" friction="2.4 0.06 0.02" condim="4" contype="1" conaffinity="1"/>
      <geom name="pblock_top_cross1" type="box" pos="0 0 0.0154" size="0.010 0.0024 0.0006" rgba="0.10 0.14 0.12 1" contype="0" conaffinity="0"/>
      <geom name="pblock_top_cross2" type="box" pos="0 0 0.0154" size="0.0024 0.010 0.0006" rgba="0.10 0.14 0.12 1" contype="0" conaffinity="0"/>
    </body>
"""

    elif task_id == 4:
        # Task 4: Precision AirPods Insertion (Pearl-White Open Case w/ Angled Sapphire Dock + AirPod)
        dock_walls = _hollow_ring_geoms_xml(
            prefix="dock_wall",
            n_seg=16,
            radius=0.0182,
            half_thick=0.0018,
            half_height=0.018,
            z_center=0.0,
            rgba="0.10 0.44 0.98 1",
            friction="0.08 0.01 0.005",
        )
        dock_flare = _hollow_ring_geoms_xml(
            prefix="dock_flare",
            n_seg=16,
            radius=0.0210,
            half_thick=0.0016,
            half_height=0.0042,
            z_center=0.019,
            rgba="0.16 0.56 1.0 1",
            friction="0.06 0.01 0.005",
            flare_angle=30.0,
        )
        task_world = f"""
    <!-- Shallow desktop earbud pickup stand holding AirPod upright-angled at ~20 deg -->
    <body name="pod_stand" pos="-0.08 -0.05 0.0">
      <freejoint name="fj_pod_stand"/>
      <geom name="pstand_base" type="cylinder" pos="0 0 0.0025" size="0.022 0.0025" rgba="0.12 0.14 0.18 1" mass="1.6" friction="2.5 0.05 0.02"/>
      <geom name="pstand_back" type="box" pos="0 -0.009 0.009" size="0.012 0.0025 0.005" rgba="0.15 0.18 0.23 1" friction="0.3 0.01 0.005"/>
      <geom name="pstand_front" type="box" pos="0 0.008 0.013" size="0.012 0.0025 0.008" rgba="0.15 0.18 0.23 1" friction="0.25 0.01 0.005"/>
      <geom name="pstand_side_l" type="box" pos="-0.010 0 0.011" size="0.0025 0.010 0.006" rgba="0.15 0.18 0.23 1" friction="0.25 0.01 0.005"/>
      <geom name="pstand_side_r" type="box" pos="0.010 0 0.011" size="0.0025 0.010 0.006" rgba="0.15 0.18 0.23 1" friction="0.25 0.01 0.005"/>
    </body>

    <!-- Glossy Pearl-White Open AirPods Charging Case with Angled Sapphire-Blue Right Dock -->
    <body name="airpod_case" pos="0.07 0.06 0.0">
      <freejoint name="fj_case"/>
      <!-- Lower solid case chassis & dark deck framing around the right angled dock (zero overlap into hollow bore!) -->
      <geom name="case_bottom" type="box" pos="0 0 0.004" size="0.038 0.027 0.004" material="mat_gloss_white" mass="2.4" friction="2.6 0.05 0.02"/>
      <geom name="case_left_half" type="box" pos="-0.0225 0 0.022" size="0.0155 0.027 0.016" material="mat_gloss_white"/>
      <geom name="case_right_outer" type="box" pos="0.0368 0 0.022" size="0.0020 0.027 0.016" material="mat_gloss_white"/>
      <geom name="case_front_wall" type="box" pos="0.015 -0.0250 0.024" size="0.019 0.0022 0.018" material="mat_gloss_white"/>
      <!-- Poka-yoke front lip blocks 180-deg backwards speaker bulge (keeps pod_z > 0.053m if backwards!) -->
      <geom name="case_pokayoke_lip" type="box" pos="0.015 -0.0235 0.046" size="0.015 0.0022 0.0045" material="mat_gloss_white" friction="0.10 0.01 0.005"/>
      <geom name="case_back_wall" type="box" pos="0.015 0.0260 0.020" size="0.019 0.0022 0.014" material="mat_gloss_white"/>
      <geom name="case_led" type="sphere" pos="0 -0.0255 0.022" size="0.0022" rgba="0.80 0.88 0.98 1" contype="0" conaffinity="0"/>

      <!-- Left seated reference earbud (visual fixture) -->
      <geom name="seated_pod_head" type="ellipsoid" pos="-0.015 0.004 0.041" size="0.009 0.011 0.008" rgba="0.72 0.76 0.82 1" contype="0" conaffinity="0"/>

      <!-- Raised Open Pearl-White Hinged Lid leaning BACKWARD (+26 deg) completely clear of the dock pocket -->
      <geom name="case_open_lid" type="box" pos="0 0.0385 0.054" euler="26 0 0" size="0.036 0.0038 0.017" material="mat_gloss_white" friction="0.12 0.01 0.005"/>
      <geom name="case_dock_align_bar" type="box" pos="0.015 0.043 0.070" size="0.009 0.0032 0.0014" rgba="0.08 0.94 0.48 1" contype="0" conaffinity="0"/>

      <!-- Angled 16-deg Sapphire-Blue Hollow Charging Dock Channel at local (+0.015, 0.0, 0.022) -->
      <body name="angled_dock" pos="0.015 0.001 0.022" euler="-16 0 0">
        <geom name="dock_bottom_contact" type="cylinder" pos="0 0 -0.017" size="0.014 0.0015" rgba="0.05 0.14 0.35 1" friction="0.4 0.01 0.005" solref="0.008 1.0"/>
        {dock_walls}
        {dock_flare}
      </body>
    </body>

    <!-- Compact Pearl-White AirPod Earbud (well-conditioned inertia prevents numerical contact instability) -->
    <body name="airpod" pos="-0.08 -0.05 0.035">
      <freejoint name="fj_airpod"/>
      <inertial pos="0 0.002 0.004" mass="0.075" diaginertia="0.00004 0.00004 0.00003"/>
      <geom name="pod_stem" type="capsule" fromto="0 0 -0.018 0 0 0.013" size="0.0064" material="mat_gloss_white" friction="2.4 0.06 0.02" condim="4" solref="0.008 1.0"/>
      <geom name="pod_coral_tip" type="cylinder" pos="0 0 -0.019" size="0.0065 0.0035" rgba="0.98 0.20 0.28 1" friction="0.12 0.01 0.005" condim="4" solref="0.008 1.0"/>
      <!-- Contoured speaker head offset toward +local_y with warm-gold acoustic cap -->
      <geom name="pod_neck_grip" type="box" pos="0 0.001 0.013" size="0.0068 0.0072 0.007" material="mat_gloss_white" friction="2.5 0.06 0.02" condim="4" solref="0.008 1.0"/>
      <geom name="pod_speaker_bulge" type="ellipsoid" pos="0 0.0075 0.017" size="0.0090 0.0102 0.0078" material="mat_gloss_white" friction="0.12 0.01 0.005" solref="0.008 1.0"/>
      <geom name="pod_gold_cap" type="ellipsoid" pos="0 0.0085 0.0242" size="0.0070 0.0082 0.0024" rgba="0.98 0.78 0.08 1" contype="0" conaffinity="0"/>
    </body>
"""
    else:
        raise ValueError(f"Invalid task_id={task_id}; expected 0..4")

    return f"<mujoco model='intact_zero_task_{task_id}'>\n{header}\n  <worldbody>\n{world_prefix}\n{task_world}\n  </worldbody>\n{actuators}\n</mujoco>"


def _get_base_model(task_id: int) -> mujoco.MjModel:
    key = (os.getpid(), task_id)
    model = _BASE_MODEL_CACHE.get(key)
    if model is None:
        xml = _build_task_xml(task_id)
        model = mujoco.MjModel.from_xml_string(xml)
        _BASE_MODEL_CACHE[key] = model
    return model


def _get_renderer(task_id: int, width: int, height: int) -> mujoco.Renderer:
    key = (os.getpid(), task_id, width, height)
    renderer = _RENDERER_CACHE.get(key)
    if renderer is None:
        base_model = _get_base_model(task_id)
        renderer = mujoco.Renderer(base_model, height=height, width=width)
        _RENDERER_CACHE[key] = renderer
    return renderer


class Arena:
    """5-Task 3D MuJoCo Tabletop Robotics Simulator for Heuristic Learning."""

    max_steps: int = 160

    def __init__(self, task_id: int = 0, seed: int = 0, perturbed: bool = False) -> None:
        if task_id not in TASK_NAMES:
            raise ValueError(f"task_id must be in 0..4, got {task_id!r}")
        self.task_id = int(task_id)
        self.seed = int(seed)
        self.perturbed = bool(perturbed)

        base_model = _get_base_model(self.task_id)
        self._base_body_mass = base_model.body_mass.copy()
        self._base_body_inertia = base_model.body_inertia.copy()
        self._base_geom_friction = base_model.geom_friction.copy()
        self._base_dof_damping = base_model.dof_damping.copy()
        self._base_dof_frictionloss = base_model.dof_frictionloss.copy()

        # Copy MjModel per Arena instance so concurrent instances never clobber randomized mass/friction
        self.model = copy.copy(base_model)
        self.data = mujoco.MjData(self.model)

        self._ee_site_id = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_SITE, "ee_site")
        self.step_count = 0
        self.rng = np.random.default_rng(self.seed)

        # Current Cartesian IK setpoint [x, y, z, yaw]
        self._cmd_pos = np.array([0.0, -0.205, 0.215], dtype=np.float64)
        self._cmd_yaw = 0.0

        # Task-specific episode metadata (never exposed in RGB observation)
        self._slot_index = 3
        self._slot_qpos = 0.0
        self._perturb_step = 32
        self._perturbation_done = False
        self._perturbation_displaced = False
        self._perturb_origin_xy = (0.0, 0.0)
        self._success_streak = 0
        self._last_perturb_vec = (0.0, 0.0)
        self._striker_pivot_lock: tuple[float, float, float] | None = None

    def _set_freejoint_pose(
        self,
        joint_name: str,
        pos: tuple[float, float, float],
        quat: tuple[float, float, float, float] = (1.0, 0.0, 0.0, 0.0),
    ) -> None:
        jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, joint_name)
        qadr = int(self.model.jnt_qposadr[jid])
        dadr = int(self.model.jnt_dofadr[jid])
        self.data.qpos[qadr : qadr + 3] = pos
        self.data.qpos[qadr + 3 : qadr + 7] = quat
        self.data.qvel[dadr : dadr + 6] = 0.0

    def _apply_domain_randomization(self) -> None:
        """Restore base physical parameters and apply +/-20% mass & friction jitter if perturbed."""
        self.model.body_mass[:] = self._base_body_mass
        self.model.body_inertia[:] = self._base_body_inertia
        self.model.geom_friction[:] = self._base_geom_friction
        self.model.dof_damping[:] = self._base_dof_damping
        self.model.dof_frictionloss[:] = self._base_dof_frictionloss

        if not self.perturbed:
            mujoco.mj_setConst(self.model, self.data)
            return

        # Randomize manipulated object mass, inertia & contact friction by +/-20%
        target_bodies = {
            0: ["active_letter_block"],
            1: ["rubiks_top"],
            2: ["marker"],
            3: ["perturb_block"],
            4: ["airpod"],
        }[self.task_id]
        for bname in target_bodies:
            bid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, bname)
            mass_scale = float(self.rng.uniform(0.80, 1.20))
            self.model.body_mass[bid] = self._base_body_mass[bid] * mass_scale
            self.model.body_inertia[bid] = self._base_body_inertia[bid] * mass_scale
            g_adr = int(self.model.body_geomadr[bid])
            g_num = int(self.model.body_geomnum[bid])
            for gid in range(g_adr, g_adr + g_num):
                fric_scale = float(self.rng.uniform(0.80, 1.20))
                self.model.geom_friction[gid, 0] = self._base_geom_friction[gid, 0] * fric_scale

        if self.task_id == 1:
            jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "j_cube_top")
            dadr = int(self.model.jnt_dofadr[jid])
            self.model.dof_damping[dadr] = self._base_dof_damping[dadr] * float(self.rng.uniform(0.80, 1.20))
            self.model.dof_frictionloss[dadr] = self._base_dof_frictionloss[dadr] * float(self.rng.uniform(0.80, 1.20))

        mujoco.mj_setConst(self.model, self.data)

    def reset(self, seed: int | None = None) -> np.ndarray:
        """Reset episode deterministically and return 128x128x3 uint8 ego_rgb camera frame."""
        if seed is not None:
            self.seed = int(seed)
        # Mix task_id, seed, and perturbed bit so every split/mode draws clean independent streams
        seed_seq = np.random.SeedSequence([self.seed, self.task_id, int(self.perturbed)])
        self.rng = np.random.default_rng(seed_seq)

        mujoco.mj_resetData(self.model, self.data)
        self._apply_domain_randomization()
        self.step_count = 0
        self._perturbation_done = False
        self._perturbation_displaced = False
        self._perturb_origin_xy = (0.0, 0.0)
        self._success_streak = 0
        self._last_perturb_vec = (0.0, 0.0)
        self._striker_pivot_lock = None

        # Home pose parked high at back border so ego_rgb sees 100% of workspace unoccluded at t=0
        self._cmd_pos = np.array([0.0, -0.205, 0.215], dtype=np.float64)
        self._cmd_yaw = 0.0
        q_home = _solve_arm_ik(self._cmd_pos[0], self._cmd_pos[1], self._cmd_pos[2], self._cmd_yaw, 0.0)
        self.data.qpos[0:5] = q_home
        self.data.qpos[5:7] = 0.041  # Gripper open (8.2cm span)
        self.data.ctrl[0:5] = q_home
        self.data.ctrl[5:7] = 0.041

        scale = 2.5 if self.perturbed else 1.0

        if self.task_id == 0:
            # Tray pose + randomized empty slot (any of the 4 J-E-P-A slots!) + displaced block
            tray_x = float(self.rng.uniform(-0.022 * scale, 0.022 * scale))
            tray_y = float(0.092 + self.rng.uniform(-0.014 * scale, 0.014 * scale))
            tray_yaw = float(self.rng.uniform(-0.09 * scale, 0.09 * scale))
            self._set_freejoint_pose("fj_tray", (tray_x, tray_y, 0.0), _quat_from_z_yaw(tray_yaw))

            slot_xs = (-0.0675, -0.0225, 0.0225, 0.0675)
            self._slot_index = int(self.rng.integers(0, 4))
            empty_local_x = slot_xs[self._slot_index]
            self._slot_qpos = empty_local_x - 0.0675
            jid_slot = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "j_slot_x")
            self.data.qpos[int(self.model.jnt_qposadr[jid_slot])] = self._slot_qpos

            cos_t, sin_t = math.cos(tray_yaw), math.sin(tray_yaw)
            filled_slots = [sx for idx, sx in enumerate(slot_xs) if idx != self._slot_index]
            for idx, sx in enumerate(filled_slots):
                wx = tray_x + sx * cos_t
                wy = tray_y + sx * sin_t
                self._set_freejoint_pose(f"fj_seated_{idx}", (wx, wy, 0.018), _quat_from_z_yaw(tray_yaw))

            bx = float(self.rng.uniform(-0.060 * scale, 0.060 * scale))
            by = float(-0.068 + self.rng.uniform(-0.020 * scale, 0.020 * scale))
            byaw = float(self.rng.uniform(-0.30 * scale, 0.30 * scale))
            self._set_freejoint_pose("fj_active_block", (bx, by, 0.014), _quat_from_z_yaw(byaw))

        elif self.task_id == 1:
            # Randomized Rubik's Cube x, y, yaw so hardcoded coordinates ALWAYS fail!
            cx = float(self.rng.uniform(-0.054 * scale, 0.054 * scale))
            cy = float(0.015 + self.rng.uniform(-0.044 * scale, 0.044 * scale))
            cyaw = float(self.rng.uniform(-0.42 * scale, 0.42 * scale))
            self._set_freejoint_pose("fj_rubiks", (cx, cy, 0.0), _quat_from_z_yaw(cyaw))
            jid_top = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "j_cube_top")
            self.data.qpos[int(self.model.jnt_qposadr[jid_top])] = 0.0

        elif self.task_id == 2:
            # Randomized Marker + Saddle on one side and Hollow Holder Cup on the other
            side_flip = -1.0 if (self.perturbed and self.rng.random() < 0.5) else 1.0
            sx = float(side_flip * (-0.085) + self.rng.uniform(-0.022 * scale, 0.022 * scale))
            sy = float(-0.035 + self.rng.uniform(-0.024 * scale, 0.024 * scale))
            syaw = float(self.rng.uniform(-0.36 * scale, 0.36 * scale))

            cx = float(side_flip * 0.085 + self.rng.uniform(-0.022 * scale, 0.022 * scale))
            cy = float(0.055 + self.rng.uniform(-0.024 * scale, 0.024 * scale))
            if math.hypot(cx - sx, cy - sy) < 0.11:
                cx = sx + side_flip * 0.12

            self._set_freejoint_pose("fj_saddle", (sx, sy, 0.0), _quat_from_z_yaw(syaw))
            self._set_freejoint_pose("fj_cup", (cx, cy, 0.0), (1.0, 0.0, 0.0, 0.0))

            # Seat marker leaning at -24 deg around saddle local X (cap leans toward saddle +local_y)
            tilt = math.radians(-24.0)
            m_quat = _quat_mul(_quat_from_z_yaw(syaw), _quat_from_x_pitch(tilt))
            mx = sx - 0.004 * math.sin(syaw)
            my = sy + 0.004 * math.cos(syaw)
            self._set_freejoint_pose("fj_marker", (mx, my, 0.044), m_quat)

        elif self.task_id == 3:
            # Live Mid-Flight Perturbation task: target pad & initial core block pose + perturb step 25..45
            side_flip = -1.0 if (self.perturbed and self.rng.random() < 0.5) else 1.0
            px = float(side_flip * 0.088 + self.rng.uniform(-0.020 * scale, 0.020 * scale))
            py = float(0.068 + self.rng.uniform(-0.020 * scale, 0.020 * scale))
            bx = float(side_flip * (-0.065) + self.rng.uniform(-0.022 * scale, 0.022 * scale))
            by = float(-0.042 + self.rng.uniform(-0.020 * scale, 0.020 * scale))
            if math.hypot(px - bx, py - by) < 0.115:
                px = bx + side_flip * 0.125
            byaw = float(self.rng.uniform(-0.35 * scale, 0.35 * scale))

            self._set_freejoint_pose("fj_pad", (px, py, 0.0), (1.0, 0.0, 0.0, 0.0))
            self._set_freejoint_pose("fj_perturb_block", (bx, by, 0.0155), _quat_from_z_yaw(byaw))
            # Trigger mid-reach knock during step 25..36 (or immediately if block is lifted early!)
            self._perturb_step = int(self.rng.integers(25, 37))
            # Park crimson striker outside workspace perimeter until strike window
            for jname, val in (("j_striker_x", 0.0), ("j_striker_y", 0.0), ("j_striker_yaw", 0.0), ("j_striker_slide", -0.38)):
                jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, jname)
                self.data.qpos[int(self.model.jnt_qposadr[jid])] = val
            self.data.ctrl[7] = -0.38

        elif self.task_id == 4:
            # Precision AirPods Insertion: randomized pickup stand + AirPod and open Charging Case
            side_flip = -1.0 if (self.perturbed and self.rng.random() < 0.5) else 1.0
            sx = float(side_flip * (-0.082) + self.rng.uniform(-0.022 * scale, 0.022 * scale))
            sy = float(-0.045 + self.rng.uniform(-0.022 * scale, 0.022 * scale))
            pyaw = float(self.rng.uniform(-0.38 * scale, 0.38 * scale))

            cx = float(side_flip * 0.072 + self.rng.uniform(-0.022 * scale, 0.022 * scale))
            cy = float(0.058 + self.rng.uniform(-0.022 * scale, 0.022 * scale))
            if math.hypot(cx - sx, cy - sy) < 0.115:
                cx = sx + side_flip * 0.125
            cyaw = float(self.rng.uniform(-0.32 * scale, 0.32 * scale))

            self._set_freejoint_pose("fj_pod_stand", (sx, sy, 0.0), _quat_from_z_yaw(pyaw))
            self._set_freejoint_pose("fj_case", (cx, cy, 0.0), _quat_from_z_yaw(cyaw))

            tilt = math.radians(-16.0)
            p_quat = _quat_mul(_quat_from_z_yaw(pyaw), _quat_from_x_pitch(tilt))
            self._set_freejoint_pose("fj_airpod", (sx, sy, 0.032), p_quat)

        # Let initial contacts settle cleanly over 12 physics steps before rendering frame 0
        for _ in range(12):
            mujoco.mj_step(self.model, self.data)

        return self._render_ego_rgb()

    def _trigger_task3_perturbation(self) -> None:
        """Aim & fire the physical bright-crimson pneumatic striker ram to knock the block mid-reach."""
        bid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "perturb_block")
        pad_id = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "target_pad")

        bx, by = float(self.data.xpos[bid, 0]), float(self.data.xpos[bid, 1])
        px, py = float(self.data.xpos[pad_id, 0]), float(self.data.xpos[pad_id, 1])
        ex, ey = float(self.data.site_xpos[self._ee_site_id, 0]), float(self.data.site_xpos[self._ee_site_id, 1])

        # Choose a safe open tabletop landing target ~8.5-10.5cm away inside inner workspace and clear of pad & gripper
        best_target = (0.0, 0.0)
        best_score = -1e9
        for cand_idx in range(32):
            ang = float(self.rng.uniform(-math.pi, math.pi)) if cand_idx < 20 else (cand_idx * math.pi / 6.0)
            dist = float(self.rng.uniform(0.085, 0.105))
            tx = bx + dist * math.cos(ang)
            ty = by + dist * math.sin(ang)
            if not (-0.118 <= tx <= 0.118 and -0.088 <= ty <= 0.108):
                continue
            d_pad = math.hypot(tx - px, ty - py)
            d_ee = math.hypot(tx - ex, ty - ey)
            if d_pad < 0.072:
                continue
            score = min(d_pad, 0.15) + 0.8 * min(d_ee, 0.15) - 0.6 * (abs(tx) + abs(ty))
            if score > best_score:
                best_score = score
                best_target = (tx, ty)

        dx = best_target[0] - bx
        dy = best_target[1] - by
        strike_yaw = math.atan2(dy, dx)

        # Align striker rail origin with block's current XY along strike_yaw, start ram 7.8cm behind block, and fire!
        for jname, val in (
            ("j_striker_x", bx),
            ("j_striker_y", by),
            ("j_striker_yaw", strike_yaw),
            ("j_striker_slide", -0.078),
        ):
            jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, jname)
            self.data.qpos[int(self.model.jnt_qposadr[jid])] = val
            self.data.qvel[int(self.model.jnt_dofadr[jid])] = 0.0

        # Command pneumatic ram actuator forward through impact stroke
        self._striker_pivot_lock = (bx, by, strike_yaw)
        self._perturb_origin_xy = (bx, by)
        self.data.ctrl[7] = 0.015
        self._perturbation_done = True
        self._last_perturb_vec = (math.cos(strike_yaw), math.sin(strike_yaw))

    def step(self, action: np.ndarray | list[float] | tuple[float, ...]) -> tuple[np.ndarray, bool, dict[str, Any]]:
        """Advance physics by 1 control step using normalized action (x, y, z, yaw, gripper) in [-1, 1]^5."""
        act = np.asarray(action, dtype=np.float64).reshape(-1)
        if act.size != 5:
            raise ValueError(f"Expected 5D action (x, y, z, yaw, gripper), got shape {act.shape}")
        act = np.clip(act, -1.0, 1.0)

        target_pos = np.array(
            [
                WS_X_CENTER + WS_X_HALF * act[0],
                WS_Y_CENTER + WS_Y_HALF * act[1],
                0.5 * (WS_Z_MIN + WS_Z_MAX) + 0.5 * (WS_Z_MAX - WS_Z_MIN) * act[2],
            ],
            dtype=np.float64,
        )
        target_yaw = float(act[3]) * math.pi
        # agrip <= 0 opens up to 4.1cm per finger (8.2cm span); agrip > 0 closes firmly to -0.0028m preload
        finger_ctrl = 0.041 * (-act[4]) if act[4] < 0.0 else (0.020 * (1.0 - act[4]) - 0.0028 * act[4])
        finger_ctrl = max(-0.003, min(0.041, float(finger_ctrl)))

        # Smooth Cartesian slew-rate limiting + substep interpolation prevents ballistic overshoot
        prev_pos = self._cmd_pos.copy()
        delta_pos = target_pos - prev_pos
        d_norm = float(np.linalg.norm(delta_pos))
        if d_norm > MAX_POS_STEP:
            delta_pos = delta_pos * (MAX_POS_STEP / d_norm)
        next_pos = prev_pos + delta_pos

        prev_yaw = self._cmd_yaw
        dyaw = _angle_diff(target_yaw, prev_yaw)
        dyaw = max(-MAX_YAW_STEP, min(MAX_YAW_STEP, dyaw))
        next_yaw = _angle_diff(prev_yaw + dyaw, 0.0)

        self._cmd_pos = next_pos
        self._cmd_yaw = next_yaw
        self.step_count += 1

        perturbation_applied = False
        if self.task_id == 3:
            bid_pb = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "perturb_block")
            early_lift = (self.step_count >= 20) and (float(self.data.xpos[bid_pb, 2]) > 0.022)
            if (not self._perturbation_done) and (self.step_count == self._perturb_step or early_lift):
                self._perturb_step = self.step_count
                self._trigger_task3_perturbation()
                perturbation_applied = True
            elif self._perturbation_done:
                if self.step_count <= self._perturb_step + 3:
                    self.data.ctrl[7] = 0.015
                else:
                    self.data.ctrl[7] = -0.38

        for sub in range(1, N_SUBSTEPS + 1):
            if self.task_id == 0:
                jid_slot = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "j_slot_x")
                self.data.qpos[int(self.model.jnt_qposadr[jid_slot])] = self._slot_qpos
                self.data.qvel[int(self.model.jnt_dofadr[jid_slot])] = 0.0
            if self.task_id == 3 and self._striker_pivot_lock is not None:
                lx, ly, lyaw = self._striker_pivot_lock
                for jname, val in (("j_striker_x", lx), ("j_striker_y", ly), ("j_striker_yaw", lyaw)):
                    jid = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, jname)
                    self.data.qpos[int(self.model.jnt_qposadr[jid])] = val
                    self.data.qvel[int(self.model.jnt_dofadr[jid])] = 0.0
            alpha = sub / N_SUBSTEPS
            sub_pos = prev_pos + alpha * delta_pos
            sub_yaw = prev_yaw + alpha * dyaw
            q_des = _solve_arm_ik(
                float(sub_pos[0]),
                float(sub_pos[1]),
                float(sub_pos[2]),
                float(sub_yaw),
                float(self.data.qpos[4]),
            )
            self.data.ctrl[0:5] = q_des
            self.data.ctrl[5:7] = finger_ctrl
            mujoco.mj_step(self.model, self.data)

        if self.task_id == 3 and self._perturbation_done and not self._perturbation_displaced:
            bid_pb = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "perturb_block")
            if math.hypot(
                float(self.data.xpos[bid_pb, 0]) - self._perturb_origin_xy[0],
                float(self.data.xpos[bid_pb, 1]) - self._perturb_origin_xy[1],
            ) > 0.008:
                self._perturbation_displaced = True

        raw_success, metric, reason = self._evaluate_task()
        self._success_streak = (self._success_streak + 1) if raw_success else 0
        success = self._success_streak >= 3
        if raw_success and not success:
            reason = "settling_hold"
        done = bool(success or self.step_count >= self.max_steps)

        ee_pos = self.data.site_xpos[self._ee_site_id]
        ee_yaw = _body_z_yaw(self.data.site_xmat[self._ee_site_id])
        info: dict[str, Any] = {
            "success": bool(success),
            "step": self.step_count,
            "task_id": self.task_id,
            "task_name": TASK_NAMES[self.task_id],
            "perturbed": self.perturbed,
            "metric": float(metric),
            "reason": "success" if success else (reason if done else "in_progress"),
            "ee_pos": (float(ee_pos[0]), float(ee_pos[1]), float(ee_pos[2])),
            "ee_yaw": float(ee_yaw),
            "perturbation_applied": perturbation_applied,
        }
        if perturbation_applied:
            info["perturbation_vec"] = self._last_perturb_vec

        rgb = self._render_ego_rgb()
        return rgb, done, info

    def _evaluate_task(self) -> tuple[bool, float, str]:
        """Evaluate genuine 3D physical completion of the active task."""
        finger_span = float(self.data.qpos[5] + self.data.qpos[6])
        ee_z = float(self.data.site_xpos[self._ee_site_id, 2])

        if self.task_id == 0:
            bid_blk = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "active_letter_block")
            bid_slot = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "target_slot_marker")
            bid_tray = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "jepa_tray")
            jid_blk = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "fj_active_block")

            b_pos = self.data.xpos[bid_blk]
            s_pos = self.data.xpos[bid_slot]
            xy_err = float(math.hypot(b_pos[0] - s_pos[0], b_pos[1] - s_pos[1]))
            b_yaw = _body_z_yaw(self.data.xmat[bid_blk])
            t_yaw = _body_z_yaw(self.data.xmat[bid_tray])
            yaw_err = abs(_angle_diff(b_yaw, t_yaw))
            speed = float(np.linalg.norm(self.data.qvel[int(self.model.jnt_dofadr[jid_blk]) : int(self.model.jnt_dofadr[jid_blk]) + 3]))
            released = (finger_span > 0.042) or (ee_z > float(b_pos[2]) + 0.032)

            if xy_err < 0.017 and float(b_pos[2]) < 0.021 and yaw_err < 0.36 and speed < 0.08 and released:
                return True, xy_err, "success"
            if xy_err >= 0.017:
                return False, xy_err, f"slot_xy_err={xy_err:.3f}m"
            if yaw_err >= 0.36:
                return False, yaw_err, f"letter_yaw_err={yaw_err:.2f}rad"
            return False, xy_err, "not_released_or_settling"

        if self.task_id == 1:
            jid_top = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "j_cube_top")
            bid_base = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "rubiks_base")
            top_angle = float(self.data.qpos[int(self.model.jnt_qposadr[jid_top])])
            top_vel = abs(float(self.data.qvel[int(self.model.jnt_dofadr[jid_top])]))
            ang_err = abs(top_angle - (0.5 * math.pi))
            base_up = float(self.data.xmat[bid_base].reshape(3, 3)[2, 2])
            released = (finger_span > 0.042) or (ee_z > 0.115)

            if ang_err < 0.22 and top_vel < 0.35 and base_up > 0.96 and released:
                return True, ang_err, "success"
            if ang_err >= 0.22:
                return False, ang_err, f"top_layer_angle={math.degrees(top_angle):.1f}deg_target=90deg"
            return False, ang_err, "not_released_or_settling"

        if self.task_id == 2:
            bid_m = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "marker")
            bid_c = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "holder_cup")
            jid_m = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "fj_marker")

            m_pos = self.data.xpos[bid_m]
            c_pos = self.data.xpos[bid_c]
            m_rot = self.data.xmat[bid_m].reshape(3, 3)
            c_up = float(self.data.xmat[bid_c].reshape(3, 3)[2, 2])
            xy_err = float(math.hypot(m_pos[0] - c_pos[0], m_pos[1] - c_pos[1]))
            upright_cos = float(m_rot[2, 2])  # +1.0 = cap upright
            speed = float(np.linalg.norm(self.data.qvel[int(self.model.jnt_dofadr[jid_m]) : int(self.model.jnt_dofadr[jid_m]) + 3]))
            released = (finger_span > 0.032) or (ee_z > float(m_pos[2]) + 0.052)

            if (
                xy_err < 0.018
                and 0.032 < float(m_pos[2]) < 0.062
                and upright_cos > 0.90
                and c_up > 0.95
                and speed < 0.10
                and released
            ):
                return True, xy_err, "success"
            if xy_err >= 0.018:
                return False, xy_err, f"cup_xy_err={xy_err:.3f}m"
            if upright_cos <= 0.90:
                return False, 1.0 - upright_cos, f"marker_tilt_cos={upright_cos:.2f}"
            return False, xy_err, f"marker_z={float(m_pos[2]):.3f}m_or_held"

        if self.task_id == 3:
            bid_b = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "perturb_block")
            bid_p = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "target_pad")
            jid_b = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "fj_perturb_block")

            b_pos = self.data.xpos[bid_b]
            p_pos = self.data.xpos[bid_p]
            xy_err = float(math.hypot(b_pos[0] - p_pos[0], b_pos[1] - p_pos[1]))
            speed = float(np.linalg.norm(self.data.qvel[int(self.model.jnt_dofadr[jid_b]) : int(self.model.jnt_dofadr[jid_b]) + 3]))
            released = (finger_span > 0.042) or (ee_z > float(b_pos[2]) + 0.032)

            # Must have survived a real mid-flight physical displacement before succeeding!
            if self._perturbation_displaced and xy_err < 0.031 and float(b_pos[2]) < 0.024 and speed < 0.08 and released:
                return True, xy_err, "success"
            if not self._perturbation_displaced:
                return False, xy_err, "awaiting_perturbation_window"
            return False, xy_err, f"pad_xy_err={xy_err:.3f}m"

        # Task 4: Precision AirPods Insertion into angled sapphire charging dock
        bid_pod = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "airpod")
        bid_dock = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "angled_dock")
        bid_case = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_BODY, "airpod_case")
        jid_pod = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_JOINT, "fj_airpod")

        pod_pos = self.data.xpos[bid_pod]
        dock_pos = self.data.xpos[bid_dock]
        xy_err = float(math.hypot(pod_pos[0] - dock_pos[0], pod_pos[1] - dock_pos[1]))
        pod_yaw = _body_z_yaw(self.data.xmat[bid_pod])
        case_yaw = _body_z_yaw(self.data.xmat[bid_case])
        yaw_err = abs(_angle_diff(pod_yaw, case_yaw))
        pod_up = float(self.data.xmat[bid_pod].reshape(3, 3)[2, 2])
        case_up = float(self.data.xmat[bid_case].reshape(3, 3)[2, 2])
        speed = float(np.linalg.norm(self.data.qvel[int(self.model.jnt_dofadr[jid_pod]) : int(self.model.jnt_dofadr[jid_pod]) + 3]))
        released = (finger_span > 0.026) or (ee_z > float(pod_pos[2]) + 0.036)

        if (
            xy_err < 0.018
            and 0.016 < float(pod_pos[2]) < 0.048
            and yaw_err < 0.85
            and pod_up > 0.75
            and case_up > 0.95
            and speed < 0.08
            and released
        ):
            return True, xy_err, "success"
        if xy_err >= 0.018:
            return False, xy_err, f"dock_xy_err={xy_err:.3f}m"
        if yaw_err >= 0.85:
            return False, yaw_err, f"pod_yaw_err={yaw_err:.2f}rad"
        return False, xy_err, f"pod_z={float(pod_pos[2]):.3f}m_not_seated"

    def _render_ego_rgb(self) -> np.ndarray:
        """Fast 128x128 uint8 workspace camera sensor render with zero privileged state."""
        renderer = _get_renderer(self.task_id, 128, 128)
        renderer.update_scene(self.data, camera="ego_rgb")
        renderer.scene.flags[mujoco.mjtRndFlag.mjRND_SHADOW] = 0
        renderer.scene.flags[mujoco.mjtRndFlag.mjRND_REFLECTION] = 0
        return np.array(renderer.render(), dtype=np.uint8, copy=True)

    def render_camera(self, cam_name: str = "hero_cam", width: int = 960, height: int = 540) -> np.ndarray:
        """Render high-resolution studio cinema view ('hero_cam', 'side_cam', 'closeup_cam', or 'ego_rgb')."""
        if width <= 0 or height <= 0 or width > 1280 or height > 720:
            raise ValueError(f"Resolution ({width}x{height}) must be within 1..1280 x 1..720")
        cam_id = mujoco.mj_name2id(self.model, mujoco.mjtObj.mjOBJ_CAMERA, cam_name)
        if cam_id < 0:
            raise ValueError(f"Unknown camera {cam_name!r}; valid: hero_cam, side_cam, closeup_cam, ego_rgb")
        renderer = _get_renderer(self.task_id, int(width), int(height))
        renderer.update_scene(self.data, camera=cam_name)
        if cam_name == "ego_rgb":
            renderer.scene.flags[mujoco.mjtRndFlag.mjRND_SHADOW] = 0
            renderer.scene.flags[mujoco.mjtRndFlag.mjRND_REFLECTION] = 0
        else:
            renderer.scene.flags[mujoco.mjtRndFlag.mjRND_SHADOW] = 1
            renderer.scene.flags[mujoco.mjtRndFlag.mjRND_REFLECTION] = 1
        return np.array(renderer.render(), dtype=np.uint8, copy=True)

    def close(self) -> None:
        """Compatibility no-op (renderers are safely cached per-process by PID & resolution)."""
        return None
