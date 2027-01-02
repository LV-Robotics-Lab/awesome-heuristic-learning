"""World-frame dance tracking with centroidal preview and contact odometry.

Long swings use a previewed stance heading and bounded momentum feedback.
Static recovery uses a short lateral transfer, followed by capture and
centering swings. All distances are in metres and angles in radians.
"""

import math

import mujoco as mj
import numpy as np
from scipy.linalg import solve_banded
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.optimize import isotonic_regression, minimize

from benchmark import contract
from benchmark.contract import CLIP_FPS, MotorCmd29


def smooth(x, width):
    return gaussian_filter1d(x, width, axis=0, mode="nearest")


def rate(x):
    return np.gradient(x, axis=0) * CLIP_FPS


def bound(x, low, high):
    return min(high, max(low, x))


def ramp(x):
    t = np.clip(x, 0, 1) if isinstance(x, np.ndarray) else bound(x, 0, 1)
    return t * t * (3 - 2 * t)


def lateral(x):
    """Horizontal components of x cross the vertical axis."""
    return np.array([x[1], -x[0]])


def heading(quat):
    w, x, y, z = quat
    return math.atan2(2 * (w * z + x * y), w * w + x * x - y * y - z * z)


def rotation(yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    return np.array([[c, -s], [s, c]])


def rotate_heading(qu, half):
    """Apply a world-Z rotation without changing the gravity vector in the pelvis."""
    return np.cos(half) * qu + np.sin(half) * qu[:, [3, 2, 1, 0]] * [-1, -1, 1, 1]


def preview(cop, height):
    """Bounded solution of x - h/g x'' = effective ZMP, at rest at both ends."""
    a = height * (CLIP_FPS**2 / 9.81)
    band = np.array([-np.roll(a, 1), 1 + 2 * a, -np.roll(a, -1)])
    band[1, [0, -1]] -= a[[0, -1]]
    return solve_banded((1, 1), band, cop)


def frames(seconds):
    return round(CLIP_FPS * seconds)


def schedule(pos, angles, low):
    """Resolve overlapping motion into swings separated by double support."""
    n, events, settled = len(pos), [], {}
    speed, turn = np.linalg.norm(smooth(rate(pos[:, :, :2]), 2), axis=2), abs(smooth(rate(angles), 2))
    lift = smooth(low - np.min(low, axis=1, keepdims=True), 1.6)
    # Express rotation as speed at the edge of the sole. Subtracting the
    # lower sole height cancels common vertical motion and floor offsets.
    motion = smooth(speed + 0.072 * turn + 4 * lift, 2.5)
    # Sustained relative clearance distinguishes a free leg from a jump.
    for k in range(2):
        edges = np.flatnonzero(np.diff(np.r_[0, lift[:, k] > 0.04, 0]))
        for a, b in edges.reshape(-1, 2):
            sustained = b - a > frames(0.55)
            cropped = (a == 0 or b == n) and np.min(lift[a:b, k]) > 0.10
            if (sustained or cropped) and np.max(lift[a:b, k]) > 0.14:
                events.append(((a + b) // 2, k, b - a + frames(0.24)))
    holds = events.copy()
    for k in range(2):
        score, xy = motion[:, k], pos[:, k, :2]
        peaks = np.flatnonzero((score[1:-1] > score[:-2]) & (score[1:-1] >= score[2:])) + 1
        chosen = []
        for i in peaks[np.argsort(-score[peaks])]:
            if score[i] < 0.07 or any(abs(i - t) < frames(0.54) for t in chosen):
                continue
            left, right = np.min(score[max(0, i - frames(0.32)):i]), np.min(score[i+1:i+1+frames(0.32)])
            if score[i] - max(left, right) < 0.008 or any(abs(t - i) <= h / 2 for t, _, h in holds):
                continue
            chosen.append(i)
            # Fast steps need local travel as well as net displacement,
            # so a wobble cannot borrow travel from the next stride.
            a, b = max(0, i - frames(0.47)), min(n - 1, i + frames(0.47))
            travel, near = np.linalg.norm(xy[b] - xy[a]), min(i, n - 1 - i, frames(0.24))
            moved = np.linalg.norm(xy[i + near] - xy[i - near])
            if (travel > 0.075 and moved > 0.04) or lift[i, k] > 0.06 or turn[i, k] > 1.55:
                events.append((i, k, 0))

        # Measure slow slides from rest to rest. Ignore shallow speed dips
        # within a glide and compare endpoint speeds to the pulse itself.
        v = smooth(speed[:, k], frames(0.10))
        minima = np.flatnonzero((v[1:-1] < v[:-2]) & (v[1:-1] <= v[2:])) + 1
        minima = minima[v[minima] < 0.5 * maximum_filter1d(v, frames(1.0))[minima]]
        for a, b in zip(np.r_[0, minima], np.r_[minima, n - 1]):
            peak, pulse = np.max(v[a : b + 1]), score[a : b + 1]
            if max(v[a], v[b]) > max(0.01, 0.15 * peak) or np.linalg.norm(xy[b] - xy[a]) < 0.075:
                continue
            # Center flat peaks. Require substantial travel on both sides
            # in units of time at peak speed to rule out short transients.
            i = a + round(np.mean(np.flatnonzero(np.isclose(pulse, np.max(pulse)))))
            if min(np.linalg.norm(xy[j] - xy[i]) for j in (a, b)) < 0.32 * peak:
                continue
            if not any(a - h / 2 <= t <= b + h / 2 for t, side, h in events if side == k or h):
                events.append((i, k, 0))
            # Keep an existing stance sample if it is within 1 cm of rest.
            elif np.linalg.norm(xy[b] - xy[min(i + frames(0.72), b)]) < 0.01:
                continue
            settled[i, k] = b
    events.sort(key=lambda item: (item[0], -motion[item[0], item[1]]))
    if not events:
        return []
    # Scale the swing time with distance. Bound the sampling window by
    # the next step on this side so close reversals do not cancel out.
    durations = []
    for i, k, hold in events:
        period = min((abs(t - i) for t, side, _ in events if side == k and t != i), default=frames(1.2))
        window = min(frames(0.42), period // 2)
        stride = np.linalg.norm(pos[min(n-1, i+window), k, :2] - pos[max(0, i-window), k, :2])
        ideal = frames(0.24) + frames(0.14) * ramp((stride - 0.12) / 0.39)
        limit = max(frames(0.26), round(0.5 * period) - frames(0.12))
        durations.append(hold or int(min(limit, round(ideal))))
    # Least-squares timing projection. Remove the reserved durations and
    # margins, fit nondecreasing start times, then add the reservations back.
    reserved = np.r_[0, np.cumsum(np.array(durations[:-1], dtype=int) + frames(0.1))]
    preferred = [i - length // 2 for (i, _, _), length in zip(events, durations)]
    # Resolve half-frame ties in one direction regardless of time origin.
    starts = np.floor(isotonic_regression(preferred - reserved).x + 0.5).astype(int) + reserved
    result = []
    for a, length, (i, k, hold) in zip(starts, durations, events):
        end = a + length
        if 0 <= a < end < n or (hold and a < n - 1 and end > 0):
            result.append((k, max(0, a), min(n - 1, end), i, bool(hold), settled.get((i, k))))
    return result


def project_landings(anchors, links, weight, path, pos, com, share):
    """Find the closest reachable set of world-frame foot placements.

    Even rows of D measure travel from the preceding placement of this
    foot. Odd rows measure separation from the other foot. Only the two
    initial placements are fixed. Each cost is relative to the recording.
    """
    original = np.array(anchors)
    if not links:
        return original
    a, b, lengths, _ = zip(*links)
    lengths, metric = np.array(lengths), np.array(weight[2:])[:, None]
    D = np.eye(len(anchors))[list(a)] - np.eye(len(anchors))[list(b)]
    axes = np.array([link[3] for link in links[1::2]])
    start, rows = D[:, :2] @ original[:2], np.vstack((D, D[1::2]))[:, 2:, None]

    # Interpolate unit displacements of each anchor. Preview is linear
    # for fixed height, so the same basis gives a COM trajectory. Fit
    # the midpoint, inter-foot vector, and COM over the entire motion.
    mid, diff = np.mean(path, axis=1), path[:, 0] - path[:, 1]
    center = preview(mid + (share[:, None] - 0.5) * diff, com[:, 2])
    spans, mean = pos[:, 0, :2] - pos[:, 1, :2], np.mean(pos[:, :, :2], axis=1)
    bias, balanced = np.clip(smooth(com[:, :2] - mean, 6), -0.046, 0.046), 1 - 2 * abs(share - 0.5)
    goal = com[:, :2] - bias * balanced[:, None]
    # Form the normal equations once, then eliminate the fixed initial feet.
    # Prioritize spacing when both feet bear weight. During a swing, allow
    # more deviation from the recorded span to keep the COM on course.
    spacing = (0.56 + 2.5 * balanced**2) * diff.T
    H = (0.6 * mid.T @ mid + spacing @ diff + center.T @ center) / CLIP_FPS
    rhs = (0.6 * mid.T @ mean + spacing @ spans + center.T @ goal) / CLIP_FPS
    rhs = rhs[2:] - H[2:, :2] @ original[:2] + 0.1 * metric * original[2:]
    H = H[2:, 2:] + np.diag(0.1 * metric.ravel())

    def objective(z):
        moves = z.reshape(-1, 2)
        hx = H @ moves
        return np.sum(moves * (hx - 2 * rhs)), (2 * (hx - rhs)).ravel()

    def constraints(z):
        moves = D[:, 2:] @ z.reshape(-1, 2) + start
        return np.r_[lengths**2 - np.sum(moves**2, axis=1), np.sum(moves[1::2] * axes, axis=1) - 0.11]

    def gradients(z):
        g = np.vstack((-2 * (D[:, 2:] @ z.reshape(-1, 2) + start), axes))
        return (rows * g[:, None, :]).reshape(len(g), -1)

    limits = {"type": "ineq", "fun": constraints, "jac": gradients}
    solution = minimize(objective, original[2:].ravel(), jac=True, method="SLSQP", constraints=limits)
    return np.vstack((original[:2], solution.x.reshape(-1, 2)))


class PolicyS0:
    def reset(self, nominal_xml_path, clip_data, rig="inspire_no_boom"):
        m = self.model = mj.MjModel.from_xml_path(nominal_xml_path)
        self.data, self.mass = mj.MjData(m), np.sum(m.body_mass)
        self.att_kp, self.att_kd = self.mass * np.array([[7.5, 7.5, 4.5], [0.9, 0.9, 0.55]])
        self.feet = [m.body(side + "_ankle_roll_link").id for side in ("left", "right")]
        # Both XMLs use Unitree motor order and the same four spheres per sole.
        ids = (m.geom_bodyid == self.feet[0]) & (m.geom_type == mj.mjtGeom.mjGEOM_SPHERE)
        self.radii, self.sole = m.geom_size[ids, 0], np.mean(m.geom_pos[ids], axis=0)
        self.sole[2] -= np.mean(self.radii)
        self.centers = (m.geom_pos[ids] - self.sole).T
        # Grounded height at full knee extension, allowing for sole compression.
        self.standing = self.data.qpos[2] - self.geometry()[0][0, 2] - 0.002
        self.force, self.torque, self.err = np.empty((3, 3))
        self.J, self.bias = np.zeros((2, 6, m.nv)), np.zeros(m.nv)
        self.vel, self.gyro = np.zeros((2, 3))
        self.trim = self.entry_time = self.rearm = 0.0
        self.cop_trim, self.capture, self.level = np.zeros((3, 2))
        self.catch, self.tau_filt = np.zeros((2, 2)), np.zeros(15)
        self.kp = np.array([220.0, 235, 175, 260, 80, 60] * 2 + [175, 150, 180] + [110, 105, 80, 80, 42, 7, 7] * 2)
        self.kd = np.array([15, 16, 9, 13, 4, 3] * 2 + [10, 7, 10] + [6, 6, 3, 3, 1.5, 0.42, 0.42] * 2)
        self.wrist, self.limit = np.array(contract.IDX_WRIST_PY), contract.EFFORT_LIMIT.copy()
        self.limit[13], self.limit[self.wrist] = 34, 1.22
        self.ff_limit, self.pd_limit = 0.8 * self.limit, 0.96 * self.limit
        # Allow toe loading at the long end of the ankle pitch lever.
        self.ff_limit[[4, 10]] = 0.88 * self.limit[[4, 10]]
        # Reflected inertia about the waist yaw joint in the neutral
        # posture. Keep the arm damping ratio and slow the turns and
        # short strides when the arms carry more inertia.
        waist = m.joint("waist_yaw_joint").id
        self.speed = math.sqrt(0.26 / m.dof_M0[m.jnt_dofadr[waist]])
        self.kd[15:].reshape(2, 7)[:, :5] /= self.speed
        self.prev_phase = self.last_feet = self.recovery = None
        self.ik_data, self.ik_jac = mj.MjData(m), np.zeros((6, m.nv))
        self.ik_data.qpos[:3] = 0
        self.to_clip, self.mount, self.to_world = np.eye(4)[0], np.eye(4)[0], np.eye(2)
        self.plan(clip_data)
        # Static double support. Keep the end poses and pressure offsets,
        # zero all derivatives, centroidal momentum and swing activity.
        self.holds = self.ref[[0, -1]]
        self.holds[:, 29:99] = self.holds[:, 112:124] = 0
        self.holds[:, 124:128], self.holds[:, 133] = [0.5, 0.5, 0, 0], 0

    def geometry(self, data=None):
        m, d = self.model, self.data if data is None else data
        mj.mj_kinematics(m, d)
        mj.mj_comPos(m, d)
        rot = d.xmat[self.feet].reshape(2, 3, 3)
        return d.xpos[self.feet] + rot @ self.sole, rot

    def clearance(self, pos, rot):
        """Lowest collision sphere per foot in the current FK coordinate system."""
        return pos[..., 2] + np.min(rot[..., 2, :] @ self.centers - self.radii, axis=-1)

    def footsteps(self, pos, rot, low, com, root):
        t, targets = np.arange(len(pos)), np.zeros_like(pos)
        angles = np.unwrap(np.arctan2(rot[:, :, 1, 0], rot[:, :, 0, 0]), axis=0)
        # Use a common branch when the feet straddle the yaw wrap.
        angles[:, 1] += math.tau * round((angles[0, 0] - angles[0, 1]) / math.tau)
        yaw = np.tile(angles[0], (len(pos), 1))
        swing, kick, moving = np.zeros((3, *low.shape))
        events = schedule(pos, angles, low)
        anchors, links, last, weight = list(pos[0, :, :2].copy()), [], [0, 1], [1.0, 1.0]
        course = smooth(np.mean(angles, axis=1), frames(0.36))
        path = np.zeros((len(pos), 2, 2 + len(events)))
        path[:, 0, 0] = path[:, 1, 1] = 1
        for j, (k, start, end, peak, free, landing) in enumerate(events):
            # A slow slide can continue well past the projected touchdown.
            # Sample its settled pose, otherwise use the following stance.
            following = next((i for side, _, _, i, _, _ in events[j + 1 :] if side == k), len(pos))
            sample = landing or min((peak + following) // 2, peak + frames(0.72))
            if free:
                sample = min(end + frames(0.24), len(pos) - 1)
            weight.append(min(18, ((following - peak) / frames(0.7)) ** 1.5))
            anchors.append(pos[sample, k, :2].copy())
            duration, theta = (end - start) / CLIP_FPS, course[sample]
            across = (2 * k - 1) * np.array([math.sin(theta), -math.cos(theta)])
            # Allow longer travel as the available swing time grows.
            # A long double support also allows a wider, settled stance.
            depth = ramp((self.standing - np.min(root[start:end, 2])) / 0.1)
            reach = min(1.35 * duration, (3.2 + 0.5 * depth) * duration**2 * self.speed)
            # Extra reach when the preceding stance allows a full transfer.
            rest = start - events[last[k] - 2][2] if last[k] > 1 else start
            reach += 0.06 * ramp((rest / CLIP_FPS - 0.65) / 1.1)
            links.append((j + 2, last[k], reach, None))
            gap = events[j + 1][1] - end if j + 1 < len(events) else len(pos) - end
            settle = ramp((gap - frames(0.24)) / frames(1.2))
            span = 0.48 + 0.09 * ramp((duration - 0.26) / 0.10) + 0.03 * depth
            links.append((j + 2, last[1 - k], span + (0.72 - span) * settle, across))
            last[k] = j + 2
            # Keep both horizontal speed and yaw rate zero at each end.
            u = np.minimum((t[start:] - start) / (end - start), 1)
            blend = ramp((u - 0.10) / 0.65)
            path[start:, k] *= 1 - blend[:, None]
            path[start:, k, j + 2], moving[start:end, k] = blend, 1
            room, neutral = ramp((duration - 0.26) / 0.16), theta + 0.16 * (1 - 2 * k)
            heading = angles[sample, k] * (0.54 + 0.46 * room) + neutral * (0.46 - 0.46 * room)
            # Before a sustained swing, aim the support foot along the exit
            # course. Its long axis then covers more of the weight transfer.
            if j + 1 < len(events) and events[j + 1][4] and events[j + 1][0] != k:
                heading = course[min(len(pos) - 1, events[j + 1][2] + frames(0.65))]
            yaw[start:, k] += blend * np.clip(heading - yaw[start, k], -2 * duration, 2 * duration)
            h = np.clip(np.max(low[start:end, k] - low[start:end, 1 - k]) * 0.55, 0.052, 0.074)
            targets[start:, k, 2] = min(h, 0.62 * duration**2) * np.sin(math.pi * u) ** 1.3
            # Unload before liftoff, then build pressure after touchdown.
            swing[max(0, start - frames(0.06)) : end + 1, k] = 1
            if free:
                # A slice may begin or end with this leg already in the air.
                rise = ramp((t - start) / frames(0.22)) if start else 1.0
                fall = ramp((end - t) / frames(0.22)) if end < len(pos) - 1 else 1.0
                kick[:, k] = np.maximum(kick[:, k], rise * fall)
                if end == len(pos) - 1:
                    swing[end, k] = 1
        share = 0.5 + 0.5 * smooth(moving[:, 1] - moving[:, 0], 2.2)
        targets[:, :, :2] = path @ project_landings(anchors, links, weight, path, pos, com, share)
        swing = smooth(swing, 1.5)
        return targets, yaw, swing, smooth(0.5 + 0.5 * (swing[:, 1] - swing[:, 0]), 1.3), kick

    def plan(self, clip):
        m, d = self.model, self.data
        root, raw, quat = clip["root_pos"].copy(), clip["joint_pos"], clip["root_quat_wxyz"]
        if len(raw) == 1:
            root, raw, quat = (np.repeat(a, 2, axis=0) for a in (root, raw, quat))
        n = len(raw)
        # Align quaternion signs before smoothing.
        flips = np.sum(quat[1:] * quat[:-1], axis=1) < 0
        quat = quat * np.cumprod(np.r_[1, np.where(flips, -1, 1)])[:, None]
        pos, rot, com = np.empty((n, 2, 3)), np.empty((n, 2, 3, 3)), np.empty((n, 3))
        for i in range(n):
            d.qpos[:3], d.qpos[3:7], d.qpos[7:] = root[i], quat[i], raw[i]
            pos[i], rot[i] = self.geometry()
            com[i] = d.subtree_com[1]
        low = self.clearance(pos, rot)
        # Ground the reference using the initial soft-limited pose.
        d.qpos[:3], d.qpos[3:7], d.qpos[7:] = root[0], quat[0], np.clip(raw[0], contract.SOFT_LOWER, contract.SOFT_UPPER)
        root[:, 2] -= np.min(self.clearance(*self.geometry()))
        foot, yaw, swing, share, kick = self.footsteps(pos, rot, low, com, root)
        # At full extension let the free foot rise with the pelvis instead
        # of forcing a crouch on the support side to reach a low swing pose.
        foot[:, :, 2] += 0.011 * smooth(swing**2 * ramp((root[:, 2:3] - 0.76) / 0.06), 2)
        weights = np.column_stack([share, 1 - share])
        support = np.sum(weights[:, :, None] * foot, axis=1)
        cop = support[:, :2].copy()
        # Reserve pressure travel toward both sole edges in long stances.
        outside = np.stack([-np.sin(yaw), np.cos(yaw)], axis=2)
        cop += 0.007 * smooth(outside[:, 0] * kick[:, 1:] - outside[:, 1] * kick[:, :1], 4)
        bias = smooth(com[:, :2] - np.mean(pos[:, :, :2], axis=1), 6)
        cop += np.clip(bias, -0.046, 0.046) * (1 - np.sum(swing, axis=1, keepdims=True))
        # Smooth the arms before computing momentum and inverse dynamics
        # so the planned support forces reflect the reduced hand acceleration.
        q = np.column_stack([smooth(raw[:, :15], 1.8), smooth(raw[:, 15:], 1.85 / self.speed)])
        q[:, self.wrist], q[:, 13] = smooth(q[:, self.wrist], 2.6), smooth(q[:, 13], 2.1)
        q[:, 13:15] /= np.maximum(1, (abs(q[:, 13]) + 1.4 * abs(q[:, 14])) / 0.9)[:, None]
        qu = smooth(quat, 3.3)
        # Smooth the twist about world Z independently, preserving tilt.
        twist = np.unwrap(2 * np.arctan2(qu[:, 3], qu[:, 0]))
        qu = rotate_heading(qu, 0.5 * (smooth(twist, 7.6 / math.sqrt(self.speed)) - twist)[:, None])
        qu /= np.linalg.norm(qu, axis=1)[:, None]
        # Near full extension lower the stance hip slightly, leveling both
        # hips in double support. Counter-rotate at the waist.
        roll = 2 * (qu[:, 0] * qu[:, 1] + qu[:, 2] * qu[:, 3])
        balance = weights[:, 1] - weights[:, 0]
        shift = 0.8 * balance - np.clip(roll / 0.08, -1, 1) * (1 - abs(balance))
        adjust = smooth(0.064 * shift * ramp((root[:, 2] - 0.768) / 0.036), 3.2)
        qu += qu[:, [1, 0, 3, 2]] * (0.5 * adjust[:, None]) * [-1, 1, 1, -1]
        qu /= np.linalg.norm(qu, axis=1)[:, None]
        q[:, 13] -= 0.7 * adjust
        base = np.column_stack([preview(cop, com[:, 2]), smooth(root[:, 2], 2.5)])
        x, v, ang = self.retarget(q, qu, base, pos, rot, com, foot, yaw, kick, cop)
        q[:, :12], acc = x[:, 3:], smooth(rate(v), 1.4)
        # Each row packs q/v/acc/quat (0:103), soles and COM relative to
        # the pelvis (103:112), COM and momentum derivatives in world
        # axes (112:124), then loads, swings, CoP offset, height, XY and kick.
        soles = pos.reshape(n, 6) - np.tile(x[:, :3], 2)
        self.ref = np.column_stack([q, v, acc, qu, soles, com - x[:, :3],
                                    rate(com), smooth(rate(rate(com)), 1.6), ang, smooth(rate(ang), 1.7),
                                    weights, swing, cop - support[:, :2], x[:, 2], x[:, :2], np.max(kick, axis=1)])
        self.diff, self.z = np.diff(self.ref, axis=0), root[0, 2]
        mj.mj_resetData(m, d)
        d.qpos[:3] = 0

    def clear_hands(self, q, qu, x):
        """Check the retargeted legs against an expanded hand envelope."""
        m, d, side = self.model, self.data, np.zeros(self.model.ngeom, dtype=int)
        for name, sign in (("left", 1), ("right", -1)):
            side[m.geom_bodyid == m.body(name + "_wrist_yaw_link").id] = sign
        gap, margin, outward = 0.015, m.geom_margin.copy(), np.zeros((len(q), 2))
        m.geom_margin[side != 0] += gap
        for i in range(len(q)):
            d.qpos[:3], d.qpos[3:7], d.qpos[7:19], d.qpos[19:] = x[i, :3], qu[i], x[i, 3:], q[i, 12:]
            mj.mj_forward(m, d)
            for pair, dist in zip(d.contact.geom, d.contact.dist):
                for sign in side[pair]:
                    if sign:
                        j = int(sign < 0)
                        outward[i, j] = max(outward[i, j], gap - dist)
        m.geom_margin[:] = margin
        # Widen the time window to cover tracking lag, then smooth the
        # shoulder correction before IK recomputes momentum and COM.
        clearance = maximum_filter1d(outward, frames(0.22), axis=0)
        q[:, [16, 23]] += smooth(np.minimum(0.18, 7.5 * clearance), 3) * [1, -1]

    def retarget(self, q, qu, base, pos, rot, com, foot, yaw, kick, cop):
        """Fit pelvis translation and 12 leg angles, keeping the recorded upper body.

        The two sole poses and horizontal COM give 14 tasks. Reuse the raw
        FK buffers for the corrected motion and regularize toward clip posture.
        """
        m, d, n = self.model, self.data, len(q)
        x = np.column_stack([base, q[:, :12]])
        x[:, [6, 12]] = np.maximum(x[:, [6, 12]], 0.16)
        target = np.column_stack([x[:, :3], q[:, :12]])
        # Keep the height objective active through extension. Sole contact
        # still has higher weight and the knee penalty prevents lockout.
        regular = np.tile([0.01, 0.01, 3.0] + [0.036, 0.04, 0.06, 0.027, 0.028, 0.01] * 2, (n, 1))
        regular[:, 3:] += 0.13 * np.repeat(kick**3, 6, axis=1)
        A, B, jac = np.zeros((n, 14, 15)), np.zeros((n, 14)), np.zeros((3, m.nv))
        w = ((1 - kick[:, :, None]) ** 3 * [3, 3, 3, 0.15, 0.25, 0.17]).reshape(n, 12)
        tasks = np.column_stack([w, np.full((n, 2), 1.6)])
        normal, ang, v = np.arange(15), np.empty((n, 3)), np.empty((n, 35))
        # Damped whole-body IK. Update centroidal angular momentum in the
        # preview equation as leg trajectories converge.
        columns = np.r_[:3, 6:18]
        for iteration in range(11):
            if iteration == 5:
                # Counter rapid changes in whole-body spin with a small yaw
                # correction. Reduce it for larger reflected inertia.
                phase = np.cumsum(ang[:, 2]) / CLIP_FPS
                qu[:] = rotate_heading(qu, (self.speed**1.5 * (smooth(phase, 6) - phase))[:, None])
                self.clear_hands(q, qu, x)
            if iteration in (0, 5):
                for i in range(n):
                    mj.mju_subQuat(v[i, 3:6], qu[min(n - 1, i + 1)], qu[max(0, i - 1)])
                v[:, 3:6] *= CLIP_FPS / 2
            v[:, :3], v[:, 6:18], v[:, 18:] = rate(x[:, :3]), rate(x[:, 3:]), rate(q[:, 12:])
            for i in range(n):
                d.qpos[:3], d.qpos[3:7], d.qpos[7:19], d.qpos[19:] = x[i, :3], qu[i], x[i, 3:], q[i, 12:]
                pos[i], rot[i] = self.geometry()
                com[i], d.qvel[:] = d.subtree_com[1], v[i]
                mj.mj_comVel(m, d)
                mj.mj_subtreeVel(m, d)
                ang[i] = d.subtree_angmom[1]
                for k, body in enumerate(self.feet):
                    mj.mj_jac(m, d, self.J[k, :3], self.J[k, 3:], pos[i, k], body)
                mj.mj_jacSubtreeCom(m, d, jac, 1)
                A[i, :12] = self.J.reshape(12, -1)[:, columns]
                A[i, 12:] = jac[:2, columns]
            if iteration == 10:
                break
            moment = rate(smooth(ang, 2.5))
            effective = cop + moment[:, [1, 0]] * [1, -1] / (self.mass * 9.81)
            # Adjust the pendulum time constant for vertical acceleration.
            # Smooth the height to avoid amplifying IK residuals.
            vertical = np.clip(9.81 + 0.65 * rate(rate(smooth(com[:, 2], 3.0))), 5, 15)
            center = preview(effective, com[:, 2] * 9.81 / vertical)
            residual = B[:, :12].reshape(n, 2, 6)
            residual[:, :, :3], residual[:, :, 3], residual[:, :, 4] = foot - pos, rot[:, :, 1, 2], -rot[:, :, 0, 2]
            residual[:, :, 5] = np.sin(yaw - np.arctan2(rot[:, :, 1, 0], rot[:, :, 0, 0]))
            B[:, 12:] = center - com[:, :2]
            A *= tasks[:, :, None]
            B *= tasks
            AT = A.transpose(0, 2, 1)
            H = AT @ A
            H[:, normal, normal] += regular**2
            rhs = (AT @ B[:, :, None])[:, :, 0] + regular**2 * (target - x)
            delta = np.linalg.solve(H, rhs[:, :, None])[:, :, 0]
            # Re-solve with extra penalties only on knees or ankle rolls
            # that would leave their working range in the first solve.
            for j in (6, 12, 8, 14):
                lo, hi = (0.045, 2.6) if j in (6, 12) else (-0.24, 0.24)
                bad = (x[:, j] + delta[:, j] < lo) | (x[:, j] + delta[:, j] > hi)
                H[bad, j, j] += 10
                rhs[bad, j] += 10 * (np.clip(x[bad, j] + delta[bad, j], lo, hi) - x[bad, j])
            x += np.clip(np.linalg.solve(H, rhs[:, :, None])[:, :, 0], -0.32, 0.32)
            x[:, 3:] = np.clip(x[:, 3:], contract.JOINT_LOWER[:12], contract.JOINT_UPPER[:12])
            x[:, [6, 12]] = np.maximum(x[:, [6, 12]], 0.035)
            x = smooth(x, 1.07)
        return x, v, ang

    def update_sensors(self, obs):
        d, q = self.data, self.data.qpos[3:7]
        mj.mju_mulQuat(q, self.to_clip, obs.imu_quat_wxyz)
        mj.mju_mulQuat(q, q, self.mount)
        # Change world axes at startup and at the trigger. Only the incremental
        # rotation applies to vectors already expressed in the old clip frame.
        if self.prev_phase is None or (self.prev_phase == "STANDBY_PRE" and obs.phase == "POLICY"):
            yaw = heading(q) - heading(obs.ref_root_quat[0])
            delta = np.array([math.cos(yaw / 2), 0, 0, -math.sin(yaw / 2)])
            mj.mju_mulQuat(self.to_clip, delta, self.to_clip)
            mj.mju_mulQuat(q, delta, q)
            axes = rotation(yaw)
            self.to_world = self.to_world @ axes
            self.pos_xy, self.last_feet = obs.ref_root_pos[0, :2].copy(), None
            for state in (self.vel, self.gyro, self.capture, self.cop_trim):
                state[:2] = state[:2] @ axes
            if self.recovery or self.rearm:
                self.recovery, self.rearm = None, 0.0
                self.start, self.start_z, self.entry_time = obs.q29.copy(), self.z, 0.04
        if self.prev_phase is None:
            # Trust the gravity-aligned IMU directly (mount stays identity):
            # absorbing HOLD lean into mount biases R @ accel - g and blinds pitch recovery.
            self.accel, self.start = obs.imu_acc_b.copy(), obs.q29.copy()
            d.qpos[7:], d.qvel[6:] = obs.q29, obs.dq29
        self.prev_phase = obs.phase
        self.accel += 0.75 * (obs.imu_acc_b - self.accel)
        d.qvel[3:6] += 0.7 * (obs.imu_gyro_b - d.qvel[3:6])
        # Predict joint positions with measured speeds before filtering
        # encoder innovations. This limits phase lag in the stance Jacobian.
        d.qpos[7:] += 0.5 * obs.dt_s * (d.qvel[6:] + obs.dq29)
        d.qpos[7:] += 0.24 * (obs.q29 - d.qpos[7:])
        d.qvel[6:] += 0.52 * (obs.dq29 - d.qvel[6:])

    def estimate(self, obs, R, feet, rot, weights):
        # Root linear velocity is zero in private FK, so -J*v is the
        # pelvis velocity measured by a stationary contact. Limit the
        # innovation when a touchdown or foot slip violates this assumption.
        low, vf = self.clearance(feet, rot), self.J[:, :3] @ self.data.qvel
        floor = min(low[0], low[1])
        if self.entry_time == 0:
            self.z = self.start_z = -floor
        confidence = (0.05 + weights) * np.exp(-180 * (low - floor))
        confidence /= confidence[0] + confidence[1]
        self.vel += obs.dt_s * (R @ self.accel - [0, 0, 9.81])
        self.vel -= 0.12 * np.clip(self.vel + confidence @ vf, -0.35, 0.35)
        if self.last_feet is not None:
            # Reject a foot that is still sliding or rotating on touchdown.
            speed = np.linalg.norm(vf + self.vel, axis=1)
            confidence *= np.exp(-24 * (speed - min(speed[0], speed[1])))
            delta = (confidence @ (self.last_feet - feet)) / (confidence[0] + confidence[1])
            self.pos_xy += 0.96 * delta[:2] + 0.04 * obs.dt_s * self.vel[:2]
        self.last_feet = feet
        self.z += obs.dt_s * self.vel[2] + 0.18 * (-floor - 0.002 - self.z)

    def recover(self, obs, ref, feet, rot, dv, h, goal):
        """Unweight, catch the moving COM, then bring the trailing foot alongside."""
        now, d = obs.t_s, self.data
        basis = rotation(heading(ref[99:103]))
        xy, speed = feet[:, :2] @ basis, dv[:2] @ basis
        cp = self.capture @ basis + (math.sqrt(h / 9.81) - 0.25) * speed
        if self.recovery is None:
            # Look ahead through the load transfer. A push must also be moving
            # the COM over two quiet, nearly level soles. Reject hoist motion.
            x, y = cp + 0.20 * speed
            calm = np.linalg.norm(speed) < 0.055 or (abs(x) < 0.050 and abs(y) < 0.038)
            if self.entry_time < 0.75 or now < self.rearm or calm:
                return
            if min(rot[:, 2, 2]) < 0.998 or np.linalg.norm(d.qvel[6:18]) > 0.8 or abs(self.accel[2] - 9.81) > 2:
                return
            side = abs(y) > abs(x)
            k = int(y < 0) if side else int((xy[0, 0] - xy[1, 0]) * x > 0)
            self.recovery = k, now, now + (0.37 if side else 0.096), False, side, x, xy[k] - xy[1 - k]
        k, begin, launch, follow, side, x, origin = self.recovery
        t, sign, stance = now - launch, 1 - 2 * k, 1 - k
        span, u = xy[k] - xy[stance], bound(t / 0.28, 0, 1)
        # For a sideways push, wait for the DCM to move back toward
        # the supporting leg before lifting the outside foot.
        if side and not follow and t < -0.021 and sign * cp[1] < -0.014:
            self.recovery = k, begin, now + 0.021, follow, side, x, origin
        unload = ramp((t + 0.017) / 0.043) * ramp((0.335 - t) / 0.055)
        residual = goal @ basis
        if t < 0.28:
            residual[1] += sign * (0.13 if follow else 0.30)
        share = bound(0.5 + sign * residual[1] / max(0.17, sign * span[1]), 0, 1) * (1 - unload)
        ref[124 + k], ref[124 + stance], ref[126 + k] = share, 1 - share, unload
        goal[:] = basis @ np.clip(residual - (share - 0.5) * span, [-0.14, -0.04], [0.14, 0.04])

        # Express the landing relative to the supporting sole, including
        # the static COM offset. Shorten the follow step once captured.
        bias = ref[128:130] @ basis
        cx, cy = cp + bias + 0.5 * span
        reach = cx - bias[0] + speed[0] * (0.063 * ramp((cx - 0.218) / 0.08) - 0.026)
        stride = bound(reach, -0.32, -0.135 if x < 0 and not side else 0.32)
        width = bound(sign * (cy + 0.035 * speed[1]) + 0.11, 0.32 if side else 0.26, 0.405 if side else 0.35)
        if follow:
            stride, width = bound(cx - bias[0], -0.09, 0.09), 0.29 if side else 0.27
        travel = np.array([stride, sign * width]) - origin
        # Make room for knee flexion and counter the swing's yaw momentum.
        age, lift = now - begin, math.sin(math.pi * u)
        ref[130] -= 0.052 * ramp(age / 0.21)
        ref[[16, 23]] += np.array([0.56, -0.56]) * ramp((age + 0.04) / 0.16)
        ref[[18, 25]] -= 0.75 * ramp((age + 0.06) / 0.2)
        ref[12] += 0.35 * sign * math.tanh(travel[0] * 5) * lift**2
        q, measured = ref[:12].reshape(2, 6), d.qpos[7:19].reshape(2, 6)
        q[:, :2], q[:, 3:] = measured[:, :2], measured[:, 3:]
        q[:, 3] += np.maximum(0, 0.46 - q[:, 3]) * 0.24
        if t <= 0:
            self.leg, self.dleg = q[k].copy(), np.zeros(6)
        else:
            dest = xy[stance] + origin + ramp((u + 0.055) / 0.85) * travel
            # Long strides already raise the trailing heel as the pelvis moves ahead.
            height = 0.071 - 0.020 * ramp((abs(origin[0]) - 0.15) / 0.12) if follow else 0.078
            depth = self.z + 0.006 * ramp(u) - height * lift**1.7
            self.swing_ik(k, ref, basis, dest, depth, obs.dt_s)
        if t >= 0.32:
            wide = abs(span[0]) > 0.12 or not 0.16 <= sign * span[1] <= 0.34
            if not follow and (wide or np.linalg.norm(cp) > 0.038):
                self.recovery = stance, begin, now + 0.06, True, side, x, -span
            else:
                # Rebase the hold at the new support midpoint. Retain its
                # static COM bias and ease out of the crouch at full load.
                hold = self.holds[int(obs.phase == "STANDBY_POST")]
                soles = hold[103:109].reshape(2, 3)
                hold[109:111] += np.mean(feet[:, :2] - soles[:, :2], axis=0)
                soles[:, :2], hold[131:133] = feet[:, :2], self.pos_xy
                self.recovery, self.rearm = None, now + 1.2
                self.start, self.start_z, self.entry_time = obs.q29.copy(), self.z, 0.04

    def swing_ik(self, k, ref, basis, dest, depth, dt):
        """Warm-start one damped Newton update per tick in the level pelvis frame."""
        m, d, J, i = self.model, self.ik_data, self.ik_jac, 6 * k
        d.qpos[3:7], d.qpos[7+i:13+i] = ref[99:103], self.leg
        pos, rot = self.geometry(d)
        mj.mj_jac(m, d, J[:3], J[3:], pos[k], self.feet[k])
        A, r = J[:, 6+i:12+i], rot[k]
        (x, y), (fx, fy) = basis @ dest - pos[k, :2], basis.T @ r[:2, 0]
        yaw = (1 - 2 * k) * 0.21 - math.atan2(fy, fx)
        err = np.array([x, y, -depth - pos[k, 2], r[1, 2], -r[0, 2], yaw])
        delta = np.clip(np.linalg.solve(A.T @ A + 0.0002 * np.eye(6), A.T @ err), -0.05, 0.05)
        self.leg += delta
        self.leg[3] = max(0.09, self.leg[3])
        self.dleg += 0.21 * (delta / dt - self.dleg)
        ref[i:i+6] = self.leg + 0.2 * (self.leg - self.data.qpos[7+i:13+i])
        ref[35+i:41+i] = 0.52 * self.dleg

    def step(self, obs):
        m, d = self.model, self.data
        if obs.phase == "POLICY":
            f, i = obs.ref_frame_idx, min(int(obs.ref_frame_idx), len(self.ref) - 2)
            ref = self.ref[i] + (f - i) * self.diff[i]
        else:
            ref = self.holds[int(obs.phase == "STANDBY_POST")].copy()
        q, v, acc, qu = ref[:29], ref[29:64], ref[64:99], ref[99:103]
        vectors = ref[103:124].reshape(7, 3)
        weights, swing, offset = ref[124:126], ref[126:128], ref[128:130]
        self.update_sensors(obs)
        feet, rot = self.geometry()
        mj.mj_comVel(m, d)
        mj.mj_subtreeVel(m, d)
        R = d.xmat[1].reshape(3, 3)
        for k, body in enumerate(self.feet):
            mj.mj_jac(m, d, self.J[k, :3], self.J[k, 3:], feet[k], body)
        self.estimate(obs, R, feet, rot, weights)

        # Log of the relative quaternion, expressed in world axes so the
        # vertical component regulates heading and the other two regulate tilt.
        qu /= np.linalg.norm(qu)
        mj.mju_subQuat(self.err, qu, d.qpos[3:7])
        attitude = R @ self.err
        # Align the support plan with the measured heading during a turn.
        # Keep the absolute yaw error for the restoring moment.
        turn = rotation(-attitude[2])
        vectors[:, :2] = vectors[:, :2] @ turn.T
        feet_ref, (com_ref, vc, ac, L, moment) = vectors[:2], vectors[2:]
        offset[:], acc[:2] = turn @ offset, turn @ acc[:2]
        self.gyro += 0.4 * (R @ (v[3:6] - d.qvel[3:6]) - self.gyro)
        moment += attitude * self.att_kp + self.gyro * self.att_kd
        com, dv = d.subtree_com[1], self.vel + d.subtree_linvel[1] - vc
        h = max(0.42, self.z + com[2])
        dx = (com - com_ref - weights @ (feet - feet_ref))[:2]
        # Include the spin component of angular momentum about support
        # when estimating the divergent component of motion.
        dm = lateral(d.subtree_angmom[1] - L)
        self.capture += 0.37 * (dx + 0.25 * (dv[:2] + dm / (self.mass * h)) - self.capture)
        self.cop_trim = np.clip(0.996 * self.cop_trim + 0.0006 * self.capture, -0.018, 0.018)
        goal = offset + 3.3 * self.capture + self.cop_trim
        if obs.phase != "POLICY":
            self.recover(obs, ref, feet, rot, dv, h, goal)
        dz = ref[130] - self.z
        # Ease out of HOLD from the actual encoders and grounded height,
        # even if the first observation is already in POLICY.
        if self.entry_time < 0.75:
            blend = ramp(self.entry_time / 0.75)
            v[6:] *= blend
            dz += (1 - blend) * (self.start_z - ref[130])
        # Leaky load integral. Discount nominal
        # ground compression so standing still does not wind up the load.
        self.trim = bound(0.998 * self.trim + 0.26 * (dz - 0.002), -1.8, 1.8)
        force, limits = self.force, (7.8, 16) if self.recovery else (2, 19)
        force[2] = self.mass * bound(9.81 + ac[2] + 165 * dz - 15 * dv[2] + self.trim, *limits)
        # Resolve the capture correction into load transfer and local CoPs.
        span = feet[0, :2] - feet[1, :2]
        transfer = (goal @ span) / (0.002 + span @ span)
        share = weights[0] if self.recovery else bound(weights[0] + 4 * weights[0] * weights[1] * transfer, 0, 1)
        goal -= (share - weights[0]) * span
        local = np.einsum("kij,i->kj", rot[:, :2, :2], goal)
        # The forefoot and heel contacts are 85 mm from the sole center.
        reach = 0.081 if self.recovery else 0.068 + 0.014 * ref[133]
        local = np.clip(local, [-reach, -0.028], [reach, 0.028])
        if self.recovery:
            local[:, 1] *= 1 - 0.68 * ramp(abs(local[:, 0]) / 0.07)
        cop = np.einsum("kij,kj->ki", rot[:, :2, :2], local)
        weights[:] = share, 1 - share
        lever = com[:2] - weights @ (feet[:, :2] + cop)
        # The virtual pressure point is CoP + lateral(moment) / Fz.
        # Since lateral(lateral(x)) = -x, a positive Y residual must
        # subtract roll moment to reduce the leftward reaction force.
        imbalance = np.linalg.norm(self.capture)
        overflow = goal - weights @ cop
        single = ramp((abs(share - 0.5) - 0.35) / 0.15)
        cmp_gain = max(ref[133], ramp((imbalance - 0.08) / 0.06))
        moment[:2] -= cmp_gain * single * np.clip(0.65 * force[2] * lateral(overflow), -24, 24)
        # Invert the moment balance about the COM for horizontal reaction.
        force[:2] = (force[2] * lever - lateral(moment)) / h
        force[:2] *= min(1.0, 0.44 * force[2] / (np.linalg.norm(force[:2]) + 1e-8))
        # RNE includes gravity, Coriolis and the planned inertial torque.
        d.qacc[:] = acc
        mj.mj_rne(m, d, 1, self.bias)
        tau = self.bias[6:].copy()
        yaw = bound(moment[2] + lever[0] * force[1] - lever[1] * force[0], -18, 18)
        # Reserve full hip excursion for large errors close to landing.
        # Keep swing foot placement driven by local capture balance rather than
        # open-loop odometry drift (real-floor slip can bias pos_xy by >20 cm).
        authority = 0.58 + 0.58 * ramp((imbalance - 0.10) / 0.10)
        correction = np.clip((authority * self.capture) @ R[:2, :2], -0.16, 0.16)
        if self.recovery:
            # Limit torsion about the loaded toe. Standby IK already tracks capture.
            a, b = weights @ cop
            yaw = a * force[1] - b * force[0] + bound(yaw, -2.5, 2.5)
            correction[:] = 0
        torque = self.torque
        for k in range(2):
            x, y = cop[k]
            torque[:] = y * force[2], -x * force[2], yaw
            tau -= weights[k] * (force @ self.J[k, :3, 6:] + torque @ self.J[k, 3:, 6:])
            # Counterrotate the ankle to preserve landing orientation.
            height = feet_ref[k, 2] + ref[130]
            catch = correction * swing[k] * (1 - min(1.0, max(0.0, height - 0.04) * 20))
            self.catch[k] += (0.020 + 0.05 * (1 - swing[k])) * (catch - self.catch[k])
            j, (pitch, roll) = 6 * k, self.catch[k]
            q[j], q[j + 4] = q[j] - pitch, q[j + 4] + pitch
            q[j + 1], q[j + 5] = q[j + 1] + roll, q[j + 5] - roll
        # Compensate slow pelvis tilt at the waist. Fade this out during
        # fast rotations so torso feedback does not fight the planned turn.
        self.level += 0.16 * (self.err[:2] - self.level)
        q[13:15] += 0.72 * self.level * ramp(1 - np.linalg.norm(v[3:6]) / 1.65)
        # Restore support torque faster than pose tracking to prevent sag.
        if self.entry_time < 0.75:
            q += (1 - blend) * (self.start - q)
            tau *= ramp(self.entry_time / 0.04)
            self.entry_time += obs.dt_s
        # Keep waist feedback active through large inertial loads. Only
        # reduce it when the requested correction would exceed torque room.
        scale = 1 - 0.9 * ramp((abs(tau) / self.limit - 0.46) / 0.36)
        # Soften loaded ankles to give the CoP correction more authority.
        scale[[4, 5, 10, 11]] *= 0.65 + 0.35 * np.repeat(swing, 2)
        scale[12:15] = 1
        tau = np.clip(tau, -self.ff_limit, self.ff_limit)
        pd = self.kp * (q - obs.q29) + self.kd * (v[6:] - obs.dq29)
        scale = np.minimum(scale, (self.pd_limit - np.sign(pd) * tau) / (abs(pd) + 1e-6))
        # Move some of the waist feedback into the bounded torque at
        # high load. This reduces sensitivity to velocity changes in transit.
        total = tau[13] + scale[13] * pd[13]
        # Opposing feedback can mask high feedforward torque until the
        # delayed command arrives. Reserve damping headroom in either case.
        share_ff = 0.94 * ramp((max(abs(total), abs(tau[13])) - 14) / 13)
        tau[13] += share_ff * scale[13] * pd[13]
        scale[13] *= 1 - share_ff
        # Transfer most wrist feedback into the bounded command at 250 Hz.
        # Reserve 18% for stiffness error and 0.9 Nm for in-transit changes
        # (0.05 rad at 1.18 Kp plus 1.15 rad/s at Kd, including sensor noise).
        w = self.wrist
        total = np.clip(tau[w] + pd[w], -self.pd_limit[w], self.pd_limit[w])
        uncertainty = 0.9 + 0.18 * self.kp[w] * abs(q[w] - obs.q29[w])
        scale[w] = np.minimum(0.35, (self.limit[w] - abs(total)) / uncertainty)
        tau[w] = np.clip(total - scale[w] * pd[w], -self.limit[w], self.limit[w])
        # Attenuate jitter in quiet double support and shorten the filter
        # delay during weight transfer. Keep motor-side damping in flight.
        self.tau_filt += (0.30 + 0.18 * max(swing)) * (tau[:15] - self.tau_filt)
        tau[:15] = self.tau_filt
        scale[:12] *= 0.95
        if self.recovery:
            scale[:12] *= np.repeat(0.46 + 0.54 * swing, 6)
        # Shed only opposing stance ankle feedback. Use the filtered
        # torque sent to the motors when testing the direction.
        release = 0.45 * ref[133] + 0.55 * ramp((imbalance - 0.08) / 0.08)
        for j in ((4, 5) if share > 0.5 else (10, 11)):
            if pd[j] * tau[j] < 0:
                scale[j] *= 1 - single * ramp(abs(tau[j]) / 3) * release
        return MotorCmd29(q, v[6:], self.kp * scale, self.kd * scale, tau)

    def get_state_estimate(self) -> dict:
        return {"pelvis_z": float(self.z), "v_xy": self.to_world @ self.vel[:2]}
