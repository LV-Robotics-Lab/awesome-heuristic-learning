"""World-cloud tracking at 120 Hz. Timing parameters are in control frames."""

import json
from pathlib import Path

import numpy as np

from cloud_grasp.policy import Controller, smooth
from cloud_grasp.profiles import program


class _TrackingController(Controller):
    tracking = False

    def correct(self, t, points, follow):
        if not self.tracking:
            super().correct(t, points, follow)

    def candidates(self, points):
        for p, r, pre, cost, info in super().candidates(points):
            if getattr(self, "rim", 0):
                direction = pre - p
                direction[2] = 0.0
                direction /= max(np.linalg.norm(direction), 1.0e-9)
                self.elevation = max(self.elevation, self.rim)
                a = np.deg2rad(self.elevation)
                pre = p + 0.089 * (np.cos(a) * direction + [0.0, 0.0, np.sin(a)])
            yield p, r, pre, cost, info

    def supports_tilt(self, points):
        return not getattr(self, "rim", 0) and super().supports_tilt(points)


def _velocity(centers):
    times = np.arange(len(centers), dtype=float)
    times -= times.mean()
    return float(np.clip(-120 * (times @ centers[:, 1]) / (times @ times), 0.09, 0.15))


PROFILES = json.loads(Path(__file__).with_name("candidate4.json").read_text())


def create(hand: str, spec: dict) -> "Dynamic":
    """Construct the frozen policy. Pass only robot calibration, never simulator state."""
    robot = {
        k: spec[k] for k in ("base", "offsets", "axes", "limits", "home", "tool", "cal")
    }
    return Dynamic(robot, program(), PROFILES[hand])


class Dynamic:
    """Call ready at 30 Hz from release, then step at 120 Hz for ticks 0 through 480."""

    def __init__(self, robot, program, params):
        self.robot, self.program = robot, program
        self.params = dict(params or {})
        self.centers = np.empty((481, 3))
        self.ctrl = None
        self.history = []
        self.spawn_z = None

    def ready(self, cloud: np.ndarray, env: np.ndarray) -> bool:
        """Track translation and rotation over ten ordered samples spanning 300 ms."""
        if self.spawn_z is None:
            self.spawn_z = float(cloud[:, 2].mean(dtype=float))
            z = env[:, 2]
            self.flowing = np.mean(z >= z.max() - 0.001) >= 0.18
        if self.flowing:
            return True
        self.history.append(cloud[::16].astype(float))
        self.history = self.history[-10:]
        if len(self.history) < 10:
            return False
        path = np.stack(self.history)
        displacement = path - path[0]
        center = displacement.mean(axis=1)
        rotation = displacement - center[:, None, :]
        return bool(
            np.linalg.norm(center, axis=1).max() <= 0.0015
            and np.sqrt(np.mean(np.sum(rotation**2, axis=2), axis=1)).max() <= 0.0015
            and np.sqrt(
                np.mean(np.sum(np.diff(path, axis=0) ** 2, axis=2), axis=1)
            ).max()
            <= 0.00055
        )

    def _mode(self, t, env):
        p = self.params
        z = env[:, 2]
        self.flat = float(np.mean(z >= z.max() - 0.001))
        self.belt = self.flat >= 0.18
        self.p = p.get("belt" if self.belt else "bowl", p)
        wait = self.p.get("observe", 30) if self.belt else self.p.get("settle", 95)
        if not self.belt:
            self.wait, self.close = 12, 199
            return
        self.wait = int(np.clip(round(wait), t, 108))
        self.close = int(
            np.clip(
                round(self.p.get("close_at", 199 if self.belt else 224)),
                self.wait + 100,
                230,
            )
        )

    def _plan(self, t, points, env, q):
        p = self.p
        c = self.ctrl = _TrackingController(self.robot, self.program)
        center = self.centers[t]
        self.speed = 0.0
        if self.belt:
            self.speed = _velocity(self.centers[t // 3 : t + 1])
        else:
            c.rim = p.get("steep", 78)
        cloud = points.astype(float, copy=True)
        cloud[:, 1] -= self.speed * (self.close + 22 - t) / 120
        bottom = float(points[:, 2].min())
        near = np.linalg.norm(env[:, :2] - center[:2], axis=1) < 0.085
        levels = env[near, 2]
        levels = levels[np.abs(levels - bottom) < 0.004]
        floor = float(np.median(levels)) if self.belt and len(levels) else bottom
        plane = np.array([[*cloud[:, :2].mean(0), floor]])
        self.plan_points = points.astype(float, copy=True)
        c.step(0, cloud, plane, q)
        c.tracking = True
        self.offset = np.zeros(3)
        self.ik_mm = 0.0
        if not c.ok:
            return
        self.ref = c.ref.copy()
        self.pre = self.close - 54
        self.reach = max(t + 1, self.pre - 34)
        self.lift_end = min(354, self.close + 156)
        self._trajectory()
        self.align = np.zeros(3)

    def _trajectory(self):
        """Retarget the arm at sparse IK knots while preserving the A077 finger clock."""
        c, p = self.ctrl, self.p
        frames = np.arange(self.wait, 481)
        u = np.interp(
            frames,
            [
                self.wait,
                self.reach,
                self.pre,
                self.close,
                self.close + 66,
                self.lift_end,
                480,
            ],
            [
                0,
                105,
                c.start - 54,
                c.start,
                c.grip,
                c.high,
                min(480, c.high + 480 - self.lift_end),
            ],
        )
        self.clock = np.rint(u).astype(int)
        i = np.floor(u).astype(int)
        self.base = c.cmd[i] + (u - i)[:, None] * (
            c.cmd[np.minimum(i + 1, 480)] - c.cmd[i]
        )
        knots = np.unique(
            np.r_[
                np.arange(self.reach - 30, self.lift_end, 4),
                self.reach,
                self.pre,
                self.close,
                self.lift_end,
            ]
        )
        knots = knots[knots >= self.wait]
        a = self.base[:, : c.n]
        seed = a[knots - self.wait]
        x, r, *_ = c.arm.fk(seed)
        delta = np.zeros_like(x)
        if self.belt:
            brake = self.close + p.get("brake", 58)
            coast = p.get("coast", 32)
            s = np.clip((knots - brake) / coast, 0, 1)
            travel = np.minimum(knots, brake) + coast * (s - 0.5 * s**2)
            delta[:, 1] = (
                (self.close + 22 - travel - p.get("lead", 3)) * self.speed / 120
            )
        delta[:, 2] = p.get("dz_mm", 0) / 1000.0
        lift = smooth((knots - self.close - 66) / (self.lift_end - self.close - 66))
        drop = (
            0
            if self.belt
            else np.clip(
                (self.spawn_z if self.spawn_z is not None else self.centers[0, 2])
                - self.centers[self.wait, 2],
                0,
                0.12,
            )
        )
        delta[:, 2] += lift * (
            p.get("extra_mm", 0 if self.belt else 8) / 1000.0
            + drop * p.get("drop_gain", 1)
        )
        delta *= smooth((knots - self.reach + 30) / (self.pre - self.reach + 30))[
            :, None
        ]
        goal = c.arm.ik(seed, x + delta, r, 12)
        err = c.arm.check(goal, x + delta, r)[0]
        self.ik_mm = float(1000 * err.max())
        valid = (err < 0.0025) & (np.max(abs(goal - seed), axis=1) < 0.9)
        if valid.any():
            for col, values in enumerate((goal - seed).T):
                a[:, col] += np.interp(frames, knots[valid], values[valid], left=0)
        jac = c.arm.fk(a)[2]
        self.inv = (
            jac.transpose(0, 2, 1)
            @ np.linalg.inv(jac @ jac.transpose(0, 2, 1) + 0.0004 * np.eye(6))[:, :, :3]
        )

    def _register(self, t, points):
        """Refine bowl alignment only when point correspondences pass a rigid fit."""
        c = self.ctrl
        old = self.plan_points - self.centers[self.wait]
        new = points - self.centers[t]
        if old.shape != new.shape:
            return
        u, _, vt = np.linalg.svd(old.T @ new)
        rot = vt.T @ u.T
        if np.linalg.det(rot) < 0 or np.mean((new - old @ rot.T) ** 2) > 0.001**2:
            return
        yaw = np.arctan2(rot[1, 0], rot[0, 0])
        yaw = np.clip(yaw, -0.55, 0.55) * self.p.get("turn", 0.85)
        ca, sa = np.cos(yaw), np.sin(yaw)
        R = np.array([[ca, -sa, 0.0], [sa, ca, 0.0], [0.0, 0.0, 1.0]])
        a = self.base[:, : c.n]
        knots = np.unique(np.r_[np.arange(t, self.lift_end, 5), self.lift_end])
        idx = knots - self.wait
        q = a[idx]
        x, r, *_ = c.arm.fk(q)
        move = np.clip(self.centers[t] - self.ref, -0.12, 0.12)
        pos = (x - self.ref) @ R.T + self.ref + move
        lift = smooth((knots - self.close - 66) / (self.lift_end - self.close - 66))
        pos[:, 2] -= lift * move[2] * self.p.get("drop_gain", 1.0)
        goal = c.arm.ik(q, pos, R @ r, 15)
        err = c.arm.check(goal, pos, R @ r)[0]
        if err.max() > 0.003 or np.abs(goal - q).max() > 0.95:
            return
        blend = smooth((knots - t) / (self.close - 19 - t))
        for col, values in enumerate((goal - q).T):
            a[:, col] += np.interp(np.arange(len(a)), idx, blend * values)
        self.align = move

    def _track(self, t):
        c = self.ctrl
        ref = self.ref.copy()
        if self.belt:
            ref[1] += (self.close + 22 - t) * self.speed / 120
        if t <= self.close + 23:
            residual = self.centers[t] - ref
            residual[2] = 0.0 if self.belt else np.clip(residual[2], -0.045, 0.015)
            if t <= self.close - 14:
                self.anchor = self.offset.copy()
            else:
                gain = self.p.get("follow", 0.32 if self.belt else 0.45)
                residual = self.anchor + gain * (residual - self.anchor)
            self.offset += np.clip(0.24 * (residual - self.offset), -0.0015, 0.0015)
        c.ref = ref + self.offset
        live = self.offset * smooth((t - self.wait) / (self.pre - self.wait))
        return live - self.align * smooth((t - self.pre) / 35)

    def step(self, t, points, environment, q):
        points = np.asarray(points)
        q = np.asarray(q)
        self.centers[t] = points.mean(0, dtype=float)
        if t == 0:
            self.ctrl = None
            self.home = q.copy()
            self.bottom = float(points[:, 2].min())
        if t == 12:
            self._mode(t, np.asarray(environment))
        if t < 12 or t < self.wait:
            return self.home.copy()
        if t == self.wait:
            self._plan(t, points, np.asarray(environment), q)
        c = self.ctrl
        if not c.ok:
            return self.home.copy()
        j = t - self.wait
        if t == self.pre and not self.belt:
            self._register(t, points)
        shift = self._track(t)
        cmd = self.base[j].copy()
        if t >= self.pre:
            cmd[c.n :] = c.step(int(self.clock[j]), points, environment, q)[c.n :]
        cmd[: c.n] = np.clip(cmd[: c.n] + self.inv[j] @ shift, c.arm.lo, c.arm.hi)
        return cmd

    def report(self):
        if self.ctrl is None:
            return {}
        return dict(
            self.ctrl.report(),
            scene="belt" if self.belt else "bowl",
            flat=self.flat,
            speed=self.speed,
            close_at=self.close,
            path_error_mm=self.ik_mm,
            offset_mm=(1000 * self.offset).round(2).tolist(),
        )
