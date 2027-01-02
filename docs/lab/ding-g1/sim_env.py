"""Unitree G2 torque simulation. Only observe() and the nominal inputs go to a policy."""

from __future__ import annotations

import copy
import math
from collections import deque
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

import mujoco as mj
import numpy as np

from hl_g1_wbc.assets import clip_path as resolve_clip_path
from hl_g1_wbc.assets import nominal_cache_dir, unitree_g1_scene_xml
from hl_g1_wbc.compat.core import projected_gravity
from hl_g1_wbc.compat.inspire_hand import add_inspire_hands
from hl_g1_wbc.compat.waist_coupling import add_waist_coupling

from .contract import (
    CLIP_FPS,
    CTRL_DT,
    DEFAULT_KD,
    DEFAULT_KP,
    EFFORT_LIMIT,
    G1_JOINT_NAMES,
    IDX_ANKLE_ROLL,
    IDX_WRIST_PY,
    LOOKAHEAD,
    NUM_JOINTS,
    SIM_DT,
    SOFT_LOWER,
    SOFT_UPPER,
    VELOCITY_LIMIT,
    MimicObs,
    MotorCmd29,
    clamp_motor_cmd,
)

DEFAULT_CLIP_NAME = "combo_c2_shanshenbu_langzi.npz"
RIGS = ("inspire_no_boom", "unitree_bare")
FALL_HEIGHT = 0.50
SUBSTEPS = round(CTRL_DT / SIM_DT)
FRAME_MS = round(1000 / CLIP_FPS)
TICKS_PER_FRAME = FRAME_MS // SUBSTEPS
_REFERENCE = {
    "joint_pos": NUM_JOINTS,
    "joint_vel": NUM_JOINTS,
    "root_pos": 3,
    "root_quat_wxyz": 4,
    "root_lin_vel_w": 3,
    "root_ang_vel_w": 3,
    "proj_grav": 3,
}
_METADATA = (
    "name",
    "fps",
    "joint_names",
    "default_joint_pos",
    "goal",
    "locked_joints",
    "segment_names",
    "segment_kind",
    "segment_start",
    "segment_end",
)


@dataclass(frozen=True, slots=True)
class G2PerturbConfig:
    latency_ms: int = 0
    mu: float = 1.0
    kp_scale: float = 1.0
    extra_torso_mass_kg: float = 0.0
    waist_coupling: bool = False
    gyro_noise_std: float = 0.0
    acc_noise_std: float = 0.0
    imu_pitch_bias_deg: float = 0.0
    imu_roll_bias_deg: float = 0.0
    q_noise_std: float = 0.0
    dq_noise_std: float = 0.0
    noise_seed: int = 42
    pushes: tuple[tuple[float, float, tuple[float, float, float]], ...] = ()

    def __post_init__(self):
        if type(self.latency_ms) is not int or self.latency_ms < 0:
            raise ValueError("latency_ms must be a nonnegative integer")
        if not all(
            math.isfinite(x) and x >= 0
            for x in (self.mu, self.kp_scale, self.extra_torso_mass_kg)
        ):
            raise ValueError(
                "friction, gain scale and extra mass must be finite and nonnegative"
            )
        for std in (
            self.gyro_noise_std,
            self.acc_noise_std,
            self.q_noise_std,
            self.dq_noise_std,
        ):
            if not math.isfinite(std) or std < 0:
                raise ValueError(
                    "noise standard deviations must be finite and nonnegative"
                )
        if not all(
            map(math.isfinite, (self.imu_roll_bias_deg, self.imu_pitch_bias_deg))
        ):
            raise ValueError("IMU biases must be finite")
        if type(self.noise_seed) is not int or self.noise_seed < 0:
            raise ValueError("noise_seed must be a nonnegative integer")
        for start, duration, force in self.pushes:
            if not (0 <= start < math.inf and 0 < duration < math.inf):
                raise ValueError(
                    "pushes require a nonnegative start and positive duration"
                )
            if len(force) != 3 or not all(map(math.isfinite, force)):
                raise ValueError("push force must have three finite components")


class _FrozenClip(dict):
    """Keep dict interoperability while protecting the mapping and array buffers."""

    def _reject(self, *args, **kwargs):
        raise TypeError("dance clip is read-only")

    __setitem__ = __delitem__ = __ior__ = _reject
    clear = pop = popitem = setdefault = update = _reject

    def snapshot(self):
        """Share only immutable bytes, with separate ndarray metadata."""
        return _FrozenClip(
            {
                k: np.ndarray(a.shape, dtype=a.dtype, buffer=a.base)
                for k, a in self.items()
            }
        )


def _freeze_clip(raw):
    arrays = {}
    for key in (*_REFERENCE, *_METADATA):
        if key not in raw:
            continue
        a = np.asarray(raw[key], dtype=np.float64 if key in _REFERENCE else None)
        if a.dtype.hasobject:
            raise ValueError(f"object array in {key}")
        arrays[key] = np.ndarray(a.shape, dtype=a.dtype, buffer=a.tobytes())
    frames = len(arrays["joint_pos"])
    if not frames or float(arrays["fps"]) != CLIP_FPS:
        raise ValueError("expected nonempty 50 Hz reference motion")
    if "joint_names" in arrays and tuple(arrays["joint_names"]) != G1_JOINT_NAMES:
        raise ValueError("expected G1 motor order")
    for key, size in _REFERENCE.items():
        a = arrays[key]
        if a.shape != (frames, size) or not np.isfinite(a).all():
            raise ValueError(f"invalid reference array {key}")
    return _FrozenClip(arrays)


def load_dance_clip(clip_path: str | Path | None = None) -> dict[str, Any]:
    """Read only the motion, goal features and clip metadata. Never deserialize objects."""
    resolved = resolve_clip_path(DEFAULT_CLIP_NAME) if clip_path is None else Path(clip_path)
    with np.load(resolved, allow_pickle=False) as raw:
        return _freeze_clip(raw)


@lru_cache(maxsize=4)
def _nominal_xml(rig: str, scene_xml_str: str) -> str:
    if rig not in RIGS:
        raise ValueError(f"unknown rig {rig!r}")
    scene = Path(scene_xml_str)
    spec = mj.MjSpec.from_file(str(scene))
    spec.meshdir = str(scene.parent / "meshes")
    spec.option.timestep = SIM_DT
    if rig == "inspire_no_boom":
        add_inspire_hands(spec, mass_kg=0.705)
        for side in ("left", "right"):
            yaw = f"{side}_wrist_yaw_link"
            # The Unitree scene has no named hand collision for the helper
            # to reshape. Its fingers and thumb need a separate palm.
            spec.body(yaw).add_geom(
                name=f"{side}_inspire_palm_collision",
                type=mj.mjtGeom.mjGEOM_CAPSULE,
                fromto=[0.0465, 0, 0, 0.1365, 0, 0],
                size=[0.032, 0, 0],
                contype=1,
                conaffinity=1,
                condim=1,
                group=3,
            )
            # Same-body contacts are already filtered by MuJoCo.
            for axis in ("pitch", "roll"):
                spec.add_exclude(bodyname1=yaw, bodyname2=f"{side}_wrist_{axis}_link")
        add_waist_coupling(spec, k=1.4, c=0.95)
    return spec.to_xml()


def get_nominal_xml_path(rig: str = "inspire_no_boom") -> Path:
    """Atomically publish the unperturbed rig, independent of the episode model."""
    scene = unitree_g1_scene_xml()
    xml = _nominal_xml(rig, str(scene))
    directory = nominal_cache_dir(create=True)
    path = directory / f"g1_unitree_nominal_{rig}.xml"
    if path.is_file() and path.read_text(encoding="utf-8") == xml:
        return path
    with NamedTemporaryFile(dir=directory, suffix=".xml", mode="w", delete=False, encoding="utf-8") as f:
        tmp = Path(f.name)
        f.write(xml)
    try:
        model = mj.MjModel.from_xml_path(str(tmp))
        dimensions = model.nq, model.nv, model.nu
        if dimensions != (36, 35, 29) or model.opt.timestep != SIM_DT:
            raise ValueError("invalid nominal Unitree model")
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    return path


@lru_cache(maxsize=6)
def _base_model(rig: str, coupled: bool, scene_xml_str: str):
    scene = Path(scene_xml_str)
    if rig == "unitree_bare":
        if coupled:
            spec = mj.MjSpec.from_file(str(scene))
            spec.meshdir = str(scene.parent / "meshes")
            add_waist_coupling(spec, k=1.4, c=0.95)
            model = spec.compile()
        else:
            model = mj.MjModel.from_xml_path(str(scene))
        model.opt.timestep = SIM_DT
        return model
    return mj.MjModel.from_xml_string(_nominal_xml(rig, scene_xml_str))


def _episode_model(rig: str, perturb: G2PerturbConfig):
    # Same post-compile modifications as sim2sim.unitree_model. No mj_setConst.
    scene = unitree_g1_scene_xml()
    m = copy.deepcopy(
        _base_model(rig, perturb.waist_coupling and rig == "unitree_bare", str(scene))
    )
    if perturb.extra_torso_mass_kg:
        torso = m.body("torso_link").id
        mass = m.body_mass[torso]
        m.body_mass[torso] = mass + perturb.extra_torso_mass_kg
        m.body_inertia[torso] *= (mass + perturb.extra_torso_mass_kg) / mass
    m.geom_friction[:, 0] = perturb.mu
    return m


def _yaw(quat):
    w, x, y, z = quat
    # Use the homogeneous form since the clip stores quaternions in float32.
    return math.atan2(2 * (w * z + x * y), w * w + x * x - y * y - z * z)


def _imu_bias(perturb):
    """Body-frame mounting rotation in wxyz order, R_y(pitch) R_x(roll)."""
    r = math.radians(perturb.imu_roll_bias_deg) / 2
    p = math.radians(perturb.imu_pitch_bias_deg) / 2
    cr, sr = math.cos(r), math.sin(r)
    cp, sp = math.cos(p), math.sin(p)
    return np.array([cp * cr, cp * sr, sp * cr, -sp * sr])


def _support_margin(points, center):
    """Signed distance from force-weighted CoP to the convex hull of stance soles."""

    def cross(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def chain(vertices):
        edge = []
        for v in vertices:
            while len(edge) >= 2 and cross(edge[-2], edge[-1], v) <= 0:
                edge.pop()
            edge.append(v)
        return edge[:-1]

    points.sort()
    hull = chain(points) + chain(reversed(points))
    return min(
        (
            cross(a, b, center) / max(1e-12, math.dist(a, b))
            for a, b in zip(hull, hull[1:] + hull[:1])
        ),
        default=0.0,
    )


class G2DanceEnv:
    """250 Hz interface to a 1 kHz G2 plant. Each step returns evaluator-only telemetry."""

    def __init__(
        self,
        rig: str = "inspire_no_boom",
        *,
        perturb: G2PerturbConfig | None = None,
        clip_path: str | Path | None = None,
        clip_data: dict | None = None,
        standby_pre_s: float = 0.0,
        standby_post_s: float = 0.0,
    ):
        self.rig = rig
        self.perturb = perturb or G2PerturbConfig()
        self.clip = (
            load_dance_clip(clip_path) if clip_data is None else _freeze_clip(clip_data)
        )
        self.num_frames = len(self.clip["joint_pos"])
        if not all(
            math.isfinite(t) and t >= 0 for t in (standby_pre_s, standby_post_s)
        ):
            raise ValueError("standby durations must be finite and nonnegative")
        self.pre_ms = round(standby_pre_s * 1000)
        self.policy_ms = self.num_frames * FRAME_MS
        self.post_ms = round(standby_post_s * 1000)
        self.total_ms = self.pre_ms + self.policy_ms + self.post_ms
        self.nominal_xml_path = get_nominal_xml_path(rig)
        m = self.model = _episode_model(rig, self.perturb)
        self.data = mj.MjData(m)
        self._sample = mj.MjData(m)
        self._ref = mj.MjData(m)
        jid = np.array([m.joint(n).id for n in G1_JOINT_NAMES])
        self.qadr, self.dadr = m.jnt_qposadr[jid], m.jnt_dofadr[jid]
        self._links = m.jnt_bodyid[jid]
        targets = m.actuator_trnid[:, 0].tolist()
        self.act_idx = np.array([targets.index(j) for j in jid])
        self._floor = m.geom("floor").id
        # Index both contact orderings. Include the unnamed wrist mesh as
        # well as the capsules, and count contacts with the opposite hand.
        self._hand_pairs = np.zeros((m.ngeom, m.ngeom), dtype=bool)
        active = (m.geom_contype > 0) | (m.geom_conaffinity > 0)
        for side in ("left", "right"):
            wrist = [
                m.body(f"{side}_wrist_{axis}_link").id
                for axis in ("yaw", "pitch", "roll")
            ]
            hand = active & (m.geom_bodyid == wrist[0])
            other = (m.geom_bodyid != 0) & ~np.isin(m.geom_bodyid, wrist)
            other[self._floor] = False
            self._hand_pairs[np.ix_(hand, other)] = True
            self._hand_pairs[np.ix_(other, hand)] = True
        left = m.body("left_ankle_roll_link").id
        right = m.body("right_ankle_roll_link").id
        self._feet = {
            g: m.geom_bodyid[g]
            for g in range(m.ngeom)
            if (m.geom_contype[g] or m.geom_conaffinity[g])
            and m.geom_bodyid[g] in (left, right)
            and m.geom_type[g]
            in (int(mj.mjtGeom.mjGEOM_SPHERE), int(mj.mjtGeom.mjGEOM_CAPSULE))
        }
        self._left_foot_geoms = [g for g, body in self._feet.items() if body == left]
        self._right_foot_geoms = [g for g, body in self._feet.items() if body == right]
        if not self._left_foot_geoms or not self._right_foot_geoms:
            raise ValueError("missing ankle-roll collision geometry")
        self._torso = m.body("torso_link").id
        self._pushes = tuple(
            (
                round(start * 1000),
                round((start + duration) * 1000),
                np.array(force, dtype=float),
            )
            for start, duration, force in self.perturb.pushes
        )
        self._bias = _imu_bias(self.perturb)
        self._acc = m.sensor("imu_acc").id
        self._pending = deque()
        self.reset()

    @property
    def t_s(self):
        return self.cur_ms / 1000.0

    @property
    def phase(self):
        if self.cur_ms < self.pre_ms:
            return "STANDBY_PRE"
        if self.cur_ms < self.pre_ms + self.policy_ms:
            return "POLICY"
        return "STANDBY_POST"

    @property
    def policy_elapsed_ms(self):
        return min(max(0, self.cur_ms - self.pre_ms), self.policy_ms)

    @property
    def frame_idx(self):
        return min(self.policy_elapsed_ms // FRAME_MS, self.num_frames - 1)

    @property
    def ref_frame_idx(self):
        return min(self.policy_elapsed_ms / FRAME_MS, float(self.num_frames - 1))

    @property
    def done(self):
        return self.cur_ms >= self.total_ms

    def foot_clearance(self):
        m, d = self.model, self.data
        low = math.inf
        for g in self._feet:
            z = d.geom_xpos[g, 2]
            if m.geom_type[g] == mj.mjtGeom.mjGEOM_CAPSULE:
                z -= abs(d.geom_xmat[g, 8] * m.geom_size[g, 1])
            low = min(low, z - m.geom_size[g, 0])
        return float(low)

    def place_on_ground(self):
        self.place_dz = -self.foot_clearance()
        self.data.qpos[2] += self.place_dz
        mj.mj_forward(self.model, self.data)
        return self.place_dz

    def reset(self) -> MimicObs:
        m, d, clip = self.model, self.data, self.clip
        self.cur_ms = 0
        self._pending.clear()
        self._ref_index = -1
        mj.mj_resetData(m, d)
        pose0 = np.clip(clip["joint_pos"][0], SOFT_LOWER, SOFT_UPPER)
        d.qpos[:3] = clip["root_pos"][0]
        d.qpos[3:7] = clip["root_quat_wxyz"][0]
        d.qpos[self.qadr] = pose0
        d.qvel[:] = 0.0
        mj.mj_forward(m, d)
        self.place_on_ground()
        self._sim_xy0 = d.qpos[:2].copy()
        self._ref_xy0 = clip["root_pos"][0, :2].copy()
        self._ref_yaw0 = _yaw(clip["root_quat_wxyz"][0])
        self._post_xy0 = None
        self._anchor_policy()
        zero = np.zeros(NUM_JOINTS)
        self._active = MotorCmd29(pose0, zero, DEFAULT_KP, DEFAULT_KD, zero)
        self._rng = np.random.default_rng(self.perturb.noise_seed)
        self._sample_sensors(d)
        return self.observe()

    def _anchor_policy(self):
        """Align the reference origin and heading to the true pose at R1+X."""
        self._policy_xy0 = self.data.qpos[:2].copy()
        self._policy_yaw0 = _yaw(self.data.qpos[3:7])
        self._heading = self._policy_yaw0 - self._ref_yaw0
        c, s = math.cos(self._heading), math.sin(self._heading)
        self._rotation = np.array([[c, -s], [s, c]])
        self._xy_offset = self._policy_xy0 - self._rotation @ self._ref_xy0

    def _sample_sensors(self, d):
        """Latch one sensor sample per control tick, separate from privileged state."""
        p = self.perturb
        quat = d.qpos[3:7].copy()
        if p.imu_roll_bias_deg or p.imu_pitch_bias_deg:
            mj.mju_mulQuat(quat, d.qpos[3:7], self._bias)
            mj.mju_normalize4(quat)
        self._sensors = (
            quat,
            d.qvel[3:6] + self._rng.normal(0, p.gyro_noise_std, 3),
            d.sensor(self._acc).data + self._rng.normal(0, p.acc_noise_std, 3),
            d.qpos[self.qadr] + self._rng.normal(0, p.q_noise_std, NUM_JOINTS),
            d.qvel[self.dadr] + self._rng.normal(0, p.dq_noise_std, NUM_JOINTS),
        )

    def observe(self) -> MimicObs:
        f = self.frame_idx
        if self.phase == "POLICY":
            window = (
                slice(f, f + LOOKAHEAD)
                if f + LOOKAHEAD <= self.num_frames
                else np.minimum(f + np.arange(LOOKAHEAD), self.num_frames - 1)
            )
            refs = (self.clip[key][window] for key in _REFERENCE)
        else:
            refs = (
                np.zeros((LOOKAHEAD, width))
                if key in ("joint_vel", "root_lin_vel_w", "root_ang_vel_w")
                else np.broadcast_to(self.clip[key][f], (LOOKAHEAD, width))
                for key, width in _REFERENCE.items()
            )
        return MimicObs(
            self.t_s,
            CTRL_DT,
            f,
            self.ref_frame_idx,
            *self._sensors,
            *refs,
            phase=self.phase,
        )

    def step(self, cmd: MotorCmd29) -> dict:
        """Integrate a control interval without stepping across a phase boundary."""
        if self.done:
            raise RuntimeError("clip is complete, call reset()")
        safe, clips = clamp_motor_cmd(cmd)
        self._pending.append((self.cur_ms + self.perturb.latency_ms, safe))
        m, d = self.model, self.data
        peaks = np.zeros(NUM_JOINTS)
        ratio = 0.0
        phase = self.phase
        boundary_ms = self.pre_ms if phase == "STANDBY_PRE" else self.total_ms
        penetration = 0.0
        force = d.xfrc_applied[self._torso, :3]
        for _ in range(min(SUBSTEPS, boundary_ms - self.cur_ms)):
            force.fill(0.0)
            for start_ms, end_ms, vector in self._pushes:
                if start_ms <= self.cur_ms - self.pre_ms < end_ms:
                    force += vector
            while self._pending and self._pending[0][0] <= self.cur_ms:
                _, self._active = self._pending.popleft()
            a = self._active
            q, dq = d.qpos[self.qadr], d.qvel[self.dadr]
            with np.errstate(over="raise", invalid="raise"):
                demand = (
                    (a.kp * self.perturb.kp_scale) * (a.q_des - q)
                    + a.kd * (a.dq_des - dq)
                    + a.tau_ff
                )
            d.ctrl[self.act_idx] = np.clip(demand, -EFFORT_LIMIT, EFFORT_LIMIT)
            mj.mj_step(m, d)
            # A brief penetration may have separated by the 250 Hz sample.
            penetration = max(penetration, self._hand_self_pen_mm(d))
            self.cur_ms += 1
            # Unitree motor ctrlrange can be tighter than the deploy effort limits.
            tau = d.actuator_force[self.act_idx]
            np.maximum(peaks, abs(tau), out=peaks)
            ratio = max(ratio, float(np.max(abs(demand) / EFFORT_LIMIT)))

        # mj_step leaves derived quantities at the pre-integration pose. Keep
        # mj_forward off the live data to preserve the G2 solver warm start.
        sample = self._sample
        sample.time = d.time
        sample.qpos[:] = d.qpos
        sample.qvel[:] = d.qvel
        sample.ctrl[:] = d.ctrl
        sample.xfrc_applied[:] = d.xfrc_applied
        sample.qacc_warmstart[:] = d.qacc_warmstart
        mj.mj_forward(m, sample)
        self._sample_sensors(sample)
        # Attribute the interval to the command that drove it. Pose and time
        # still refer to its endpoint, as in the direct policy benchmark.
        row = self._telemetry(tau, peaks, ratio, clips, phase, penetration)
        if self.cur_ms == self.pre_ms:
            self._anchor_policy()
        if self.cur_ms == self.pre_ms + self.policy_ms:
            self._post_xy0 = d.qpos[:2].copy()
        return row

    def _hand_self_pen_mm(self, sample):
        """Deepest hand-to-robot contact, independent of normal force."""
        contacts = sample.contact
        if not sample.ncon:
            return 0.0
        pairs = contacts.geom
        hits = self._hand_pairs[pairs[:, 0], pairs[:, 1]]
        if not hits.any():
            return 0.0
        return max(0.0, -1000.0 * float(contacts.dist[hits].min()))

    def _contact_metrics(self):
        """Peak horizontal velocity at loaded foot contacts and stance CoP margin."""
        m, d = self.model, self._sample
        wrench, velocity = np.empty(6), np.empty(6)
        stance = set()
        cx = cy = load = slip = 0.0
        for i, (a, b) in enumerate(d.contact.geom.tolist()):
            if self._floor not in (a, b):
                continue
            body = self._feet.get(b if a == self._floor else a)
            if body is None:
                continue
            mj.mj_contactForce(m, d, i, wrench)
            normal = float(wrench[0])
            if normal <= 0:
                continue
            stance.add(body)
            pos = d.contact[i].pos
            load += normal
            cx += normal * pos[0]
            cy += normal * pos[1]
            mj.mj_objectVelocity(m, d, mj.mjtObj.mjOBJ_XBODY, body, velocity, 0)
            x, y, z = pos - d.xpos[body]
            wx, wy, wz, vx, vy, _ = velocity
            slip = max(slip, math.hypot(vx + wy * z - wz * y, vy + wz * x - wx * z))
        if not load:
            return 0.0, None
        points = [
            tuple(d.geom_xpos[g, :2])
            for g, body in self._feet.items()
            if body in stance
        ]
        return slip, float(_support_margin(points, (cx / load, cy / load)))

    def _reference_fk(self, frame):
        if frame != self._ref_index:
            ref, clip = self._ref, self.clip
            ref.qpos[:3] = clip["root_pos"][frame]
            ref.qpos[2] += self.place_dz
            ref.qpos[3:7] = clip["root_quat_wxyz"][frame]
            ref.qpos[self.qadr] = clip["joint_pos"][frame]
            mj.mj_kinematics(self.model, ref)
            self._ref_index = frame
        return self._ref

    def _telemetry(self, tau, peaks, ratio, clips, phase=None, penetration=0.0):
        d, frame = self._sample, self.frame_idx
        phase = phase or self.phase
        penetration = max(penetration, self._hand_self_pen_mm(d))
        ref = self._reference_fk(frame)
        q, dq = d.qpos[self.qadr], d.qvel[self.dadr]
        pos, quat = d.qpos[:3], d.qpos[3:7]
        g, goal = projected_gravity(quat), self.clip["proj_grav"][frame]
        cosine = (g @ goal) / (np.linalg.norm(g) * np.linalg.norm(goal) + 1e-9)
        tilt = math.acos(np.clip(cosine, -1.0, 1.0))
        tilt_deg = math.degrees(tilt)
        yaw = math.remainder(_yaw(quat) - _yaw(ref.qpos[3:7]), math.tau)
        # Rotate the reference offsets into the measured heading. Preserve tilt.
        c, s = math.cos(yaw), math.sin(yaw)
        rotation_t = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
        target = (ref.xpos[self._links] - ref.qpos[:3]) @ rotation_t
        offsets = d.xpos[self._links] - pos
        mpjpe = np.linalg.norm(offsets - target, axis=1).mean()
        # Apply a single rigid transform to the whole clip, never a per-frame
        # heading correction. Drift after the trigger remains measurable.
        yaw = math.remainder(yaw - self._heading, math.tau)
        root_xy_err = pos[:2] - (self._rotation @ ref.qpos[:2] + self._xy_offset)
        left = d.geom_xpos[self._left_foot_geoms, :2].mean(axis=0)
        right = d.geom_xpos[self._right_foot_geoms, :2].mean(axis=0)
        ref_left = (
            self._rotation @ ref.geom_xpos[self._left_foot_geoms, :2].mean(axis=0)
            + self._xy_offset
        )
        ref_right = (
            self._rotation @ ref.geom_xpos[self._right_foot_geoms, :2].mean(axis=0)
            + self._xy_offset
        )
        foot_xy_err = 0.5 * (
            np.linalg.norm(left - ref_left) + np.linalg.norm(right - ref_right)
        )
        width_err = np.linalg.norm(left - right) - np.linalg.norm(ref_left - ref_right)
        q_err = q - ref.qpos[self.qadr]
        vfrac = abs(dq) / VELOCITY_LIMIT
        j = int(np.argmax(vfrac))
        slip, margin = self._contact_metrics()
        fail = None
        if pos[2] < FALL_HEIGHT:
            fail = "fall_z"
        elif tilt_deg > 20.0:
            fail = "tilt_err"
        elif vfrac[j] > 0.80:
            fail = "vel_limit"

        drift = 0.0
        if phase == "STANDBY_PRE":
            drift = float(np.linalg.norm(pos[:2] - self._sim_xy0))
        elif phase == "STANDBY_POST" and self._post_xy0 is not None:
            drift = float(np.linalg.norm(pos[:2] - self._post_xy0))
        return {
            "t_s": self.t_s,
            "frame_idx": frame,
            "phase": phase,
            "policy_frame_idx": frame,
            "standby_xy_drift_m": drift,
            "leg_max_dq": float(abs(dq[:12]).max()),
            "hand_self_pen_mm": penetration,
            "hand_self_col": bool(penetration > 0.0),
            "pelvis_pos": pos.copy(),
            "pelvis_quat": quat.copy(),
            "pelvis_vlin": d.qvel[:3].copy(),
            "q29": q,
            "dq29": dq,
            "tilt_err_rad": tilt,
            "tilt_err_deg": tilt_deg,
            "max_vfrac": float(vfrac[j]),
            "max_vfrac_joint": G1_JOINT_NAMES[j],
            "mpjpe_mm": float(mpjpe * 1000),
            "q_mae_rad": float(abs(q_err).mean()),
            "q_rmse_rad": float(np.sqrt(np.mean(q_err**2))),
            "root_xy_err_m": float(np.linalg.norm(root_xy_err)),
            "foot_xy_err_m": float(foot_xy_err),
            "stance_width_err_m": float(abs(width_err)),
            "pelvis_z_err_m": float(pos[2] - ref.qpos[2]),
            "yaw_err_rad": yaw,
            "foot_slip_mps": slip,
            "cop_margin_m": margin,
            "torque_ratio_max": ratio,
            "joint_torques": tau,
            "torque_peaks": peaks,
            "wrist_py_abs_max": float(peaks[list(IDX_WRIST_PY)].max()),
            "waist_roll_abs_nm": float(peaks[13]),
            "ankle_roll_tau": tau[list(IDX_ANKLE_ROLL)],
            "waist_coupling_val": float(abs(q[13]) + 1.4 * abs(q[14])),
            "command_clips": clips,
            "fail_reason": fail,
        }
