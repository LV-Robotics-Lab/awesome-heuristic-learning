"""Geometry-conditioned approach and palm roll from surface point clouds."""

import numpy as np
from scipy.spatial import cKDTree

from .arm import Arm
from .features import shape

UP = np.array([0.0, 0.0, 1.0])


def smooth(x):
    t = np.clip(x, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def interpolate(a, b, n):
    return a + (b - a) * smooth(np.arange(1, n + 1) / n)[:, None]


def support_plane(z, object_z):
    """Prefer the upper populated surface under the object over a slab underside."""
    below = z[z <= np.max(object_z) - 0.004]
    if not len(below):
        below = z
    level = np.quantile(below, 0.8)
    return (
        float(np.median(below[np.abs(below - level) <= 0.003]))
        if np.any(np.abs(below - level) <= 0.003)
        else float(level)
    )


class Controller:
    def __init__(self, robot, program):
        self.robot = robot
        self.original_cfg = program
        self.cfg = program
        self.fit = program.get("fit", {})
        self.hand = robot["cal"]["pads"]
        self.arm = Arm(robot, self.hand["palm"])
        self.n = len(robot["home"])

    def adjust(self, tuning, f):
        self.cfg = self.cfg.copy()
        self.fit = self.fit.copy()
        self.tune = self.tune.copy()
        self.cfg.update(fit=self.fit, robust=self.tune)
        for key in (
            "all",
            "short" if f["h"] < 50 else "tall",
            "narrow" if f["w"] < 55 else "medium" if f["w"] < 85 else "broad",
        ):
            for name, value in tuning.get(key, {}).items():
                if name in ("sx", "sy", "sz"):
                    self.cfg[{"sx": "dx", "sy": "dy", "sz": "dz"}[name]] += (
                        value / 1000.0
                    )
                elif name in self.fit:
                    self.fit[name] = value
                elif name in self.cfg:
                    self.cfg[name] = value
                else:
                    self.tune[name] = value

    def closing_arc(self, thin):
        if not getattr(self, "tune", {}).get("sync"):
            return self.hand["paths"][thin]
        if not hasattr(self, "arc"):
            ticks = np.linspace(8.0, 40.0, 20)
            blend = smooth((ticks - 6) / 32.0) if self.staged else smooth(ticks / 48.0)
            hand = self.open + blend[:, None] * (self.closed - self.open)
            thumb = self.hand["thumb"]
            lag = self.tune.get("thumb_lead", 0.0)
            blend = (
                smooth((ticks - 10 + lag) / 32.0)
                if self.staged
                else smooth((ticks + lag) / 48.0)
            )
            hand[:, thumb] = (
                self.open[thumb] + blend[:, None] * (self.closed - self.open)[thumb]
            )
            self.arc = np.stack([self.hand["pad_fk"](pose) for pose in hand])
        return self.arc

    def candidates(self, points):
        cfg = self.cfg
        scale = self.hand["scale"]
        h = self.h
        thin = h < 0.05
        self.open, b, mid, tight = self.hand["poses"][thin]
        if self.fit.get("open_delta"):
            self.open = self.open.copy()
            for joints in self.hand["flex"]:
                self.open[joints] *= 1 - self.fit["open_delta"]
        if self.tune.get("abduct", 0):
            self.open = self.open.copy()
            thumb = self.hand["thumb"]
            self.open[thumb] = np.clip(
                self.open[thumb] * (1 - self.tune["abduct"]),
                *self.hand["limits"][:, thumb],
            )
        flat = np.clip((0.032 - h) / 0.012, 0.0, 1.0)
        tall = np.clip((h - 0.045) / 0.035, 0.0, 1.0)
        curl = cfg["curl"] + flat * tight * cfg["rules"]["tightflat.curl"]
        self.closed = self.hand["shape"](b, 1.12 + curl, 1.4 + curl)
        if self.tune.get("thumb_tip"):
            thumb = self.hand["thumb"]
            self.closed[thumb[-1]] = np.clip(
                self.closed[thumb[-1]] + self.tune["thumb_tip"],
                *self.hand["limits"][:, thumb[-1]],
            )
        self.dip = tall * tight * cfg["rules"]["tighthigh.dip"]
        _, axes = np.linalg.eigh(np.cov(points[:, :2].T))
        phi = np.arctan2(*axes[:, 0][::-1])
        angles = phi + np.arange(4) * np.pi / 4
        widths = np.ptp(
            points[:, :2] @ np.stack([np.cos(angles), np.sin(angles)]), axis=0
        )
        narrow = float(widths.min())
        rod = h < 0.0225 and narrow < 0.030 and widths.max() >= 2.5 * narrow
        self.rod = rod
        self.independent = h < 0.020 and not rod and narrow < 0.060
        self.bias = []
        self.narrow = narrow
        self.azimuth = 0.0
        self.actual_entry = None
        self.actual_roll = None
        self.wide = h >= 0.055 and narrow >= 0.100
        self.staged = 0.020 <= h < 0.050 and not rod
        self.replanned = False
        self.corrected = False
        slab = not rod and h < 0.0265 and 0.030 <= narrow < 0.070
        dy = cfg["dy"]
        dz = cfg["dz"]
        if rod:
            dy = self.hand["axis_centers"][thin]
            dz += 0.002
        elif slab:
            clearance = self.hand["aperture"][thin] - narrow - 0.027 * scale
            self.dip -= min(0.004, max(0.0, 0.4 * clearance))
        elif 0.032 <= h < 0.050:
            dz += 0.003
        pitch = np.deg2rad(cfg["pitch"])
        for j in range(8):
            yaw = phi + j * np.pi / 4
            u = np.array([np.cos(yaw), np.sin(yaw), 0.0])
            side = np.cross(UP, u)
            xy = points @ np.stack([u, side], 1)
            mn, mx = xy.min(0), xy.max(0)
            w, l = mx - mn
            center = u * (mn[0] + mx[0]) * 0.5 + side * (mn[1] + mx[1]) * 0.5
            r = np.stack(
                [
                    -np.sin(pitch) * u - np.cos(pitch) * UP,
                    side,
                    np.cos(pitch) * u - np.sin(pitch) * UP,
                ],
                1,
            )
            z = (
                0.139 * scale + 0.18 * h
                if thin
                else max(0.154 * scale, 0.123 * scale + 0.47 * h)
            )
            pc = r @ mid
            z += cfg["adapt"] * (-pc[2] - 0.133 * scale)
            along = (0.064 if thin else 0.070) * scale + cfg["adapt"] * (
                pc @ u - 0.068 * scale
            )
            p = (
                center
                + UP * (self.floor + z + dz)
                - u * (along + cfg["dx"])
                - side * dy
            )
            elevation = 60 if h < 0.06 else (35 if h < 0.105 else 15)
            if self.wide:
                elevation = 78
            if rod or self.independent:
                elevation = 45
            elif h < 0.020:
                elevation = 40
                self.azimuth = 60.0
            if h >= 0.060:
                elevation = max(elevation, self.tune.get("steep", 0))
            self.elevation = elevation
            e = np.deg2rad(elevation)
            sector = 8 * np.arctan2(center[1], center[0])
            pref = np.array([np.cos(sector), np.sin(sector), 0.0])
            for sign in (-1, 1):
                pre = p + 0.089 * (np.cos(e) * sign * side + np.sin(e) * UP)
                if self.azimuth:
                    beta = np.deg2rad(self.azimuth)
                    pre = p + 0.089 * (
                        np.cos(e) * (np.cos(beta) * sign * side + np.sin(beta) * u)
                        + np.sin(e) * UP
                    )
                cost = (
                    (100 * abs(w - 0.150) if rod else 12 * w)
                    + 5 * max(0, w - 0.09)
                    + cfg["diversity"] * (1 - sign * side @ pref)
                )
                yield p, r, pre, cost, (w, l, yaw, z)

    def cones(self, points, p, r):
        """Approximate antipodal contacts with local unoriented normals.

        Entry signs share the same grasp frame. Score the best opposing pair
        along the nominal closing path before applying the timing correction.
        """
        pads = self.closing_arc(self.h < 0.05)
        world = p[::2, None, None, :] + pads @ r[::2, None].transpose(0, 1, 3, 2)
        tree = cKDTree(points)
        dist, near = tree.query(world)
        contact = dist <= 0.011
        first = np.where(contact.any(axis=1), contact.argmax(axis=1), 24)
        sample = np.minimum(first, 19)[:, None, :]
        pts = points[np.take_along_axis(near, sample, axis=1)[:, 0]]
        patch = points[tree.query(pts, k=min(28, len(points)))[1]].astype(float)
        patch -= patch.mean(2, keepdims=True)
        n = np.linalg.eigh(patch.transpose(0, 1, 3, 2) @ patch)[1][..., 0]
        line = pts[:, 1:] - pts[:, :1]
        line /= np.maximum(1e-8, np.linalg.norm(line, axis=2, keepdims=True))
        cos = np.minimum(abs((line * n[:, :1]).sum(2)), abs((line * n[:, 1:]).sum(2)))
        miss = (first[:, :1] == 24) | (first[:, 1:] == 24)
        lag = abs(first[:, :1] - first[:, 1:]) * 0.10
        costs = lag + np.maximum(0.84 - cos, 0) + miss * 1.5
        return np.repeat(costs.min(1), 2)

    def robust_cost(self, points, p, r):
        """Score the same wrist pose under a small neighborhood of center errors."""
        offsets = (
            np.array([[0, 0, 0], [4, 0, 2], [-4, 0, -2], [0, 4, -2], [0, -4, 2]])
            / 1000.0
        )
        moved = (p[None] + offsets[:, None]).reshape(-1, 3)
        cost = self.cones(points, moved, np.tile(r, (len(offsets), 1, 1))).reshape(
            len(offsets), len(p)
        )
        return 0.6 * cost.mean(0) + 0.4 * cost.max(0)

    def side_options(self, points, p, r, score, info, angles, height, balance):
        axis = r[:, :, 1]
        up = np.broadcast_to(UP, axis.shape)
        signs = np.tile([-1, 1], len(p) // 2)
        tree = cKDTree(points)
        pads = self.closing_arc(self.h < 0.05)
        mid = self.hand["poses"][self.h < 0.05][2]
        batches = []
        for angle in angles:
            a = np.deg2rad(angle) * signs
            K = up[:, :, None] * axis[:, None, :] - axis[:, :, None] * up[:, None, :]
            change = (
                np.eye(3)
                + np.sin(a)[:, None, None] * K
                + (1 - np.cos(a))[:, None, None] * (K @ K)
            )
            frame = change @ r
            target = p + r @ mid - frame @ mid
            target[:, 2] = self.floor + height * self.h - (frame @ mid)[:, 2]
            entry = max(6, 52 - angle * 0.68)
            e = np.deg2rad(entry)
            approach = target + 0.089 * (
                -np.cos(e) * signs[:, None] * axis + np.sin(e) * UP
            )
            arc = (
                pads[:12:2] @ frame[:, None].transpose(0, 1, 3, 2)
                + target[:, None, None, :]
            )
            low = arc[:, :, :, 2].min((1, 2)) - self.floor
            gap = np.linspace(0.1, 1.0, 7)
            sweep = (
                arc[:, :1]
                + (approach - target)[:, None, None, :] * gap[None, :, None, None]
            )
            clearance = tree.query(sweep)[0].min((1, 2))
            risk = (
                np.maximum(0.015 - clearance, 0) * 280
                + np.maximum(0.008 - low, 0) * 180
            )
            risk += 100 * ((clearance < 0.009) | (low < 0.001))
            base = score - self.cfg["diversity"]
            medium = self.h < 0.060
            base += 100 * (
                (info[:, 0] > 0.094)
                | (info[:, 1] > (0.125 if medium else 0.112))
                | (info[:, 1] > self.h * (2.40 if medium else 1.40))
            )
            base += 100 * ((angle >= 55) & (self.h < 0.078))
            base += np.maximum(0, info[:, 0] - 0.076) * 22
            cost = base + risk - balance * angle / 65
            batches.append(
                (
                    target,
                    frame,
                    approach,
                    cost,
                    info,
                    np.full(len(p), entry),
                    angle * signs,
                )
            )
        return batches

    def supports_tilt(self, points):
        if self.h < 0.050 or self.narrow >= 0.094:
            return False
        if self.narrow > self.h * (1.20 if self.h < 0.060 else 1.0):
            return False
        relative = (points[:, 2] - self.floor) / self.h
        middle = points[(relative > 0.34) & (relative < 0.66), :2]
        if len(middle) < 0.08 * len(points):
            return False
        yaw = np.arange(12) * np.pi / 12
        axes = np.stack((np.cos(yaw), np.sin(yaw)))
        span = np.ptp(points[:, :2] @ axes, axis=0)
        support = np.ptp(middle @ axes, axis=0)
        return np.all(support >= 0.70 * span)

    def plan(self, points, env, home):
        self.ref = points.mean(0, dtype=float)
        local = (np.abs(env[:, :2] - self.ref[:2]) < 0.18).all(1)
        z = env[local, 2]
        self.floor = (
            support_plane(z, points[:, 2])
            if self.cfg.get("support_plane")
            else float(np.median(z))
        )
        self.h = float(points[:, 2].max()) - self.floor
        self.tune = self.cfg.get("robust", {})
        self.slip = self.extra = 0.0
        self.h = float(points[:, 2].max()) - self.floor
        if self.tune.get("level", 0):
            self.h -= self.tune["level"] * np.clip(
                float(points[:, 2].min()) - self.floor, -0.002, 0.002
            )
        tuning = self.tune.get("tweak", {})
        self.profile = None
        if "routes" in self.tune:
            f = shape(points, self.floor)
            node = self.tune["routes"]
            while "axis" in node:
                node = node["left" if f[node["axis"]] < node["cut"] else "right"]
            self.profile = node["name"]
            self.cfg = node["config"]
            self.fit = self.cfg["fit"]
            self.tune = self.cfg["robust"]
        for rule in self.tune.get("bands", []):
            if self.h < rule["below"]:
                self.cfg = rule["program"]
                self.tune = self.cfg["robust"]
                self.fit = self.cfg["fit"]
                break
        if tuning:
            self.adjust(tuning, f)
        if "geometry_rule" in self.cfg:
            rule = self.cfg["geometry_rule"]
            self.cfg = self.cfg.copy()
            self.tune = self.tune.copy()
            self.fit = self.fit.copy()
            self.cfg.update(robust=self.tune, fit=self.fit)
            gap = self.hand["aperture"][self.h < 0.05]
            draw = self.hand["draw"][self.h < 0.05]
            amount = (
                float(
                    smooth(
                        (draw / max(0.01, gap) - rule.get("start", 0.19))
                        / rule.get("span", 0.28)
                    )
                )
                * rule["gain"]
            )
            self.travel_gain = amount
            if amount > 0:
                f = shape(points, self.floor)
                width = float(smooth((f["w"] - 45.0) / 55.0))
                self.cfg["dx"] += amount * (0.009 + 0.016 * width)
                self.cfg["dy"] += amount * (0.007 + 0.012 * width)
                self.cfg["pitch"] += amount * rule["angle"]
                self.fit["open_delta"] = amount * (0.40 + 0.56 * width)
                self.fit["thumb_draw"] = amount * (0.39 - 0.33 * width)
                self.tune["thumb_lead"] = amount * rule.get("lead", 0)
                self.tune["steep"] = amount * (64.0 + 14.0 * width)
                self.tune["pressure"] = amount * 0.02 * width
                if self.h < 0.050:
                    self.tune["rank_weight"] = 1.0 - 0.95 * amount
                if "curve" in rule:
                    v = rule["curve"]
                    w = f["w"]
                    x = np.clip((w - v["a"]) / v["span"], 0.0, 1.0)
                    flat = float(smooth((0.065 - self.h) / 0.025))
                    self.cfg["dx"] += (
                        amount
                        * 0.001
                        * (v["x"] + v["xw"] * x + v["xf"] * flat - 9 - 16 * width)
                    )
                    self.cfg["dy"] += (
                        amount
                        * 0.001
                        * (v["y"] + v["yw"] * x + v["yf"] * flat - 7 - 12 * width)
                    )
                    self.cfg["dz"] += amount * 0.001 * (v["z"] + v["zf"] * flat)
                    self.fit["open_delta"] = amount * np.clip(
                        v["open"] + x * v["more"], 0.0, 1.0
                    )
                    self.fit["thumb_draw"] = amount * np.clip(
                        v["draw"] - x * 0.32, 0.0, 1.0
                    )
                    self.tune["steep"] = amount * (v["elev"] + 12 * x)
                    self.tune["thumb_tip"] = amount * v["tip"]
                    self.tune["hold_gain"] = amount * v["hold"]
                    self.tune["slip"] = amount * v["slip"]
                    self.tune["thumb_lead"] = amount * v["lead"]
                    self.cfg["pitch"] += amount * (v["angle"] + v["af"] * flat)
                    self.cfg["curl"] += amount * v["curl"]
                if "seat" in rule:
                    self.tune["seat"] = rule["seat"]
                    self.travel_gain = amount
        if "override" in self.cfg:
            self.adjust({"all": self.cfg["override"]}, shape(points, self.floor))
        self.mix = None
        self.gain = self.initial_gain = self.motion = 0.0
        self.power = self.h >= self.tune.get("boundary", 0.025) and self.cfg.get(
            "power", False
        )
        p, r, pre, score, info = map(np.array, zip(*self.candidates(points)))
        small = float(smooth((0.060 - self.h) / 0.025))
        offset = self.tune.get("lower", 0.0) * small + self.tune.get("tall", 0.0) * (
            1 - small
        )
        p[:, 2] += offset
        pre[:, 2] += offset
        move = self.tune.get("center", 0.0) * r[:, :, 1]
        p += move
        pre += move
        batches = [
            (p, r, pre, score, info, np.full(len(p), self.elevation), np.zeros(len(p)))
        ]
        self.allow_tilt = self.supports_tilt(points)
        if self.allow_tilt and self.h < 0.060:
            batches.extend(
                self.side_options(points, p, r, score, info, [18, 32], 0.45, 0.25)
            )
        elif self.allow_tilt:
            batches.extend(
                self.side_options(points, p, r, score, info, [20, 40, 58], 0.52, 0.20)
            )
        p, r, pre, score, info, elev, roll = map(np.concatenate, zip(*batches))
        q0 = np.tile(home, (len(p), 1))
        top = pre + 0.084 * UP
        lift = p + 0.162 * UP
        arm = self.arm
        qg = arm.ik(q0, p, r)
        qp = arm.ik(qg, pre, r, 14)
        qt = arm.ik(qp, top, r, 14)
        ql = arm.ik(qg, lift, r, 16)
        error = np.zeros(len(p))
        for q, x in [(qg, p), (qp, pre), (qt, top), (ql, lift)]:
            e, joints = arm.check(q, x, r)
            error = np.maximum(error, e)
            score += 100 * (
                (joints[:, -2, 2] < self.floor + 0.102)
                | (joints[:, -1, 2] < self.floor + 0.060)
            )
        score += (
            0.14 * np.linalg.norm(qt - q0, axis=1)
            + 0.12 * np.linalg.norm(qg - qp, axis=1)
            + np.minimum(error * 3000, 500)
        )
        score += 100 * (abs(qt - q0).max(1) > 2.85)
        score += 100 * (abs(ql - qg).max(1) > 1.5)
        if len(p) > 16:
            path = []
            for x, y in [(q0, qt), (qt, qp), (qp, qg), (qg, ql)]:
                for f in np.linspace(0.125, 1, 8):
                    path.append(x[16:] + f * (y[16:] - x[16:]))
            joints = arm.fk(np.vstack(path))[3][:, self.n - 3 : self.n, 2].reshape(
                len(path), -1, 3
            )
            score[16:] += 120 * np.any(
                joints < self.floor + np.array([0.105, 0.115, 0.085]), axis=(0, 2)
            )
        k = int(score.argmin())
        if self.h < 0.050 and not self.rod:
            valid = (score < 90) & (error < 0.003)
            if valid.any():
                rank = self.cones(points, p, r)
                weight = self.tune.get("rank", 0.0)
                if weight:
                    rank[:16] += weight * (
                        self.robust_cost(points, p[:16], r[:16]) - rank[:16]
                    )
                rank *= self.tune.get("rank_weight", 1.0)
                alt = int(np.argmin(np.where(valid, score + rank, np.inf)))
                self.replanned = alt != k
                k = alt
        if self.h >= 0.05 and self.tune.get("wide_rank", 0.0):
            candidate = score.copy()
            candidate[:16] += self.tune["wide_rank"] * self.robust_cost(
                points, p[:16], r[:16]
            )
            valid = (score < 90) & (error < 0.003)
            if valid.any():
                k = int(np.argmin(np.where(valid, candidate, np.inf)))
        self.roll = float(roll[k])
        self.entry = float(elev[k])
        v = p[k] - pre[k]
        self.bearing = float(np.rad2deg(np.arctan2(v[1], v[0])) % 360)
        self.error = float(error[k])
        self.info = info[k]
        self.ok = self.error < 0.003 and score[k] < 90
        self.cmd = np.tile(np.r_[home, np.zeros_like(self.open)], (481, 1))
        if not self.ok:
            return
        lengths = [105, 40, 44, 10, 48, 18, 90, 125]
        self.start, self.end, self.grip, self.high = np.cumsum(lengths)[3:7]
        waypoints = [
            self.cmd[0].copy(),
            np.r_[qt[k], self.open],
            np.r_[qp[k], self.open],
            np.r_[qg[k], self.open],
            np.r_[qg[k], self.open],
            np.r_[qg[k], self.closed],
            np.r_[qg[k], self.closed],
            np.r_[ql[k], self.closed],
            np.r_[ql[k], self.closed],
        ]
        self.cmd[1:] = np.vstack(
            [interpolate(a, b, n) for a, b, n in zip(waypoints, waypoints[1:], lengths)]
        )
        if self.h < 0.032 and self.info[1] >= 0.030 and self.info[0] >= 0.030:
            hold = self.hand["shape"](
                self.closed[self.hand["thumb"]],
                1.12 + self.cfg["curl"] - 0.09,
                1.4 + self.cfg["curl"] - 0.12,
            )
            begin = self.start + 36
            f = smooth(np.arange(1, len(self.cmd) - begin + 1) / 28)
            goal = self.cmd[begin:, self.n :]
            goal += f[:, None] * (hold - goal)
        if self.staged:
            self.stagger()
        elif self.tune.get("thumb_lead"):
            idx = self.hand["thumb"]
            f = np.arange(self.end - self.start + 1)
            u = smooth((f + self.tune["thumb_lead"]) / 48)
            x = self.cmd[self.start : self.end + 1, self.n :]
            x[:, idx] = self.open[idx] + u[:, None] * (self.closed - self.open)[idx]
        if self.independent:
            thrust, free, begin = -0.08, 0.05, 14
            path = self.hand["paths"][True]
            arc = path @ r[k].T + p[k]
            distance = cKDTree(points).query(arc)[0]
            near = distance <= 0.012
            first = np.where(near.any(0), near.argmax(0), 20)
            self.bias = []
            for j, idx in enumerate(self.hand["flex"], 1):
                late = first[j] - first[0]
                gain = (
                    free if first[j] == 20 else thrust * np.clip(late / 6.0, -1.0, 1.0)
                )
                self.bias.append(float(gain))
                part = self.cmd[self.start + begin :, self.n :]
                f = smooth(np.arange(1, len(part) + 1) / 20)
                part[:, idx] = np.clip(
                    part[:, idx] + gain * f[:, None] * (self.closed - self.open)[idx],
                    *self.hand["limits"][:, idx],
                )
        if self.power:
            if self.cfg.get("adaptive"):
                self.initial_gain = self.gain = self.preference()
                self.mix = self.cmd[:, self.n :].copy()
            self.envelop()
        self.applied = np.zeros(3)
        self.original = self.cmd[[self.start, self.high], : self.n].copy()
        if self.dip:
            x = p[k] + UP * self.dip
            shifted = arm.ik(qg[k], x, r[k], 8)
            if (
                abs(shifted - qg[k]).max() < 0.12
                and arm.check(shifted, x, r[k])[0][0] < 0.001
            ):
                f = np.arange(1, self.end - self.start + 1) / (self.end - self.start)
                self.cmd[self.start + 1 : self.end + 1, : self.n] += (
                    np.sin(np.pi * f) ** 2
                )[:, None] * (shifted - qg[k])

    def preference(self):
        """Compare object span with free space between opposed pads at half closure."""
        cfg = self.cfg["adaptive"]
        gap = max(0.01, self.hand["aperture"][self.h < 0.05])
        scale = self.hand["scale"]
        width = min(self.info[0], 0.125 * scale)
        span = 0.75 * width + 0.25 * min(self.h, width * 1.5)
        demand = smooth((span / gap - cfg["start"]) / cfg["band"])
        draw = self.hand["draw"][self.h < 0.05]
        reserve = smooth((draw / gap - cfg["draw"]) / cfg["transition"])
        demand = max(demand, smooth(draw / gap / cfg["support"]))
        return float(np.clip(demand * reserve * self.fit.get("wrap", 1.0), 0, 1))

    def adapt(self, points, fingers, t):
        """Reduce closing depth once if the object is being pushed away."""
        delta = points.mean(0, dtype=float) - self.ref - self.applied
        self.motion = float(np.linalg.norm(delta[:2]))
        lag = np.abs(self.mix[t] - fingers)
        blocked = np.quantile(lag, 0.75)
        limit = self.cfg["adaptive"]["relief"]
        risk = max(
            smooth((self.motion - 0.004) / 0.015), smooth((blocked - 0.07) / 0.18)
        )
        self.gain = self.initial_gain * (1.0 - limit * risk)

    def recover(self, t, points, q):
        if (t - self.grip) % 6 == 0:
            x, r, *_ = self.arm.fk(q[: self.n])
            center = (points.mean(0, dtype=float) - x[0]) @ r[0]
            if t == self.grip:
                self.anchor = center
            drift = float(np.linalg.norm(center - self.anchor))
            self.slip = max(self.slip, drift)
            self.want = self.tune["slip"] * smooth((self.slip - 0.002) / 0.009)
            if drift > 0.04:
                self.want = 0.0
        self.extra += np.clip(self.want - self.extra, -0.003, 0.003)

    def hybrid(self, t, fingers):
        extra = getattr(self, "extra", 0.0)
        gain = getattr(self, "tune", {}).get("pressure", 0.0)
        if getattr(self, "tune", {}).get("hold_gain"):
            gain += self.tune["hold_gain"] * smooth((t - self.end) / 24)
        pinch = (
            self.mix[t] + extra * (self.closed - self.open) if extra else self.mix[t]
        )
        lo, hi = self.hand["limits"]
        cap = self.cfg["adaptive"]["cap"] + gain + extra * 0.3
        pinch = np.clip(np.clip(pinch, fingers - cap, fingers + cap), lo, hi)
        wrap = np.clip(
            np.clip(
                self.cmd[t, self.n :]
                + (extra * (self.closed - self.open) if extra else 0.0),
                fingers - (0.11 + gain + extra * 0.3),
                fingers + (0.11 + gain + extra * 0.3),
            ),
            lo,
            hi,
        )
        strength = self.initial_gain + (self.gain - self.initial_gain) * smooth(
            (t - self.start - 23) / 12
        )
        out = self.cmd[t].copy()
        out[self.n :] = pinch + strength * (wrap - pinch)
        return out

    def envelop(self):
        """Lead with the distal joints, then draw the object into the palm."""
        thumb = self.hand["thumb"]
        goal = self.hand["shape"](
            self.hand["wrap_targets"][self.h < 0.05], 1.0225 + 0.78, 1.3025 + 0.60
        )
        fraction = self.fit.get("thumb_draw", 1.0)
        if fraction != 1:
            goal[thumb] = self.closed[thumb] + fraction * (
                goal[thumb] - self.closed[thumb]
            )
        t = np.arange(len(self.cmd)) - self.start
        close = smooth((t - 24) / 42)
        lead = smooth((t - 16) / 42)
        hand = self.cmd[:, self.n :]
        hand += close[:, None] * (goal - self.closed)
        for joints in self.hand["flex"]:
            distal = joints[1:]
            hand[:, distal] += (lead - close)[:, None] * (goal - self.open)[distal]
        if self.fit.get("delay"):
            lead = smooth((t - 16 - self.fit["delay"]) / 42)
            hand[:, thumb] += (lead - close)[:, None] * (goal - self.closed)[thumb]
            self._clip_hand(hand)
            return
        hand[:, thumb] += (lead - close)[:, None] * (goal - self.closed)[thumb]
        self._clip_hand(hand)

    def _clip_hand(self, hand):
        np.clip(hand, *self.hand["limits"], out=hand)

    def stagger(self):
        x = self.cmd[self.start : self.grip + 1, self.n :]
        dest = x[-1].copy()
        f = np.arange(len(x))
        idx = self.hand["thumb"]
        x[:] = self.open + smooth((f - 6) / 32)[:, None] * (dest - self.open)
        lead = getattr(self, "tune", {}).get("thumb_lead", 0.0)
        x[:, idx] = (
            self.open[idx]
            + smooth((f - 10 + lead) / 32)[:, None] * (dest - self.open)[idx]
        )

    def correct(self, t, points, follow):
        delta = points.mean(0, dtype=float) - self.ref
        dz = delta[2]
        delta[2] = 0.0
        if follow:
            if np.linalg.norm(delta) > 0.085 or abs(dz) > 0.035:
                return
            delta -= self.applied
        amp = np.linalg.norm(delta)
        if follow:
            if amp < getattr(self, "tune", {}).get("min_drift", 0.006):
                return
            delta *= min(self.cfg["follow"], 0.018 / amp)
        else:
            if not 0.005 < amp < 0.14:
                return
            delta *= min(1.0, 0.055 / amp)
        q = self.original
        x, r, _, _ = self.arm.fk(q)
        new = self.arm.ik(q, x + self.applied + delta, r, 10)
        if self.arm.check(new, x + self.applied + delta, r)[0].max() > 0.002 or abs(
            new - self.cmd[[self.grip, self.high], : self.n]
        ).max() > (0.21 if follow else 0.42):
            return
        if follow:
            self.corrected = True
        self.applied += delta
        stop = t + (getattr(self, "tune", {}).get("response", 18) if follow else 21)
        a = self.cmd[:, : self.n]
        a[t + 1 : stop + 1] = interpolate(a[t], new[0], stop - t)
        a[stop + 1 : self.grip + 1] = new[0]
        a[self.grip + 1 : self.high + 1] = interpolate(
            new[0], new[1], self.high - self.grip
        )
        a[self.high + 1 :] = new[1]

    def step(self, t, points, environment, q):
        if t == 0:
            self.plan(points, environment, q[: self.n])
            if "preview" in self.original_cfg and getattr(self, "travel_gain", 0) > 0:
                from .preview import select

                select(
                    self,
                    self.robot,
                    points,
                    environment,
                    q[: self.n],
                    self.original_cfg["preview"],
                )
        if self.ok and t == self.start - 54:
            self.pre_q = q[: self.n].copy()
        if self.ok and t == self.start:
            x, r, *_ = self.arm.fk(np.stack([self.pre_q, q[: self.n]]))
            v = x[0] - x[1]
            self.actual_entry = round(
                float(np.rad2deg(np.arctan2(v[2], np.linalg.norm(v[:2])))), 2
            )
            self.actual_roll = round(
                float(np.rad2deg(np.arcsin(np.clip(r[1, 2, 1], -1, 1)))), 2
            )
        if self.ok and t in (self.start, self.start + 23):
            self.correct(t, points, t != self.start)
        if self.ok and self.power and t >= self.start + 10:
            if getattr(self, "mix", None) is not None:
                if t == self.start + 23:
                    self.adapt(points, q[self.n :], t)
                if self.tune.get("slip", 0.0) and t >= self.grip:
                    self.recover(t, points, q)
                out = self.hybrid(t, q[self.n :])
                if "seat" in self.tune:
                    self.seat(t, q[self.n :], out[self.n :])
                return out
            target = self.cmd[t].copy()
            fingers = q[self.n :]
            target[self.n :] = np.clip(
                np.clip(target[self.n :], fingers - 0.11, fingers + 0.11),
                *self.hand["limits"],
            )
            return target
        return self.cmd[t]

    def seat(self, t, q, goal):
        """Anchor the grasp after contact to limit finger rolling and object ejection."""
        v = self.tune["seat"]
        start = self.start + v.get("at", 34)
        if t < start:
            return
        if t == start:
            self.anchor_q = q.copy()
            self.squeeze = goal - q
            self.travel_max = q.copy()
        d = goal - q
        u = min(1.0, (t - start + 1) / v.get("fade", 6))
        cap = v.get("cap", 0.055)
        if "late" in v:
            cap += smooth((t - self.grip) / 24) * (v["late"] - cap)
        if "thumb" in v:
            limits = np.full_like(q, cap)
            limits[self.hand["thumb"]] *= v["thumb"]
            cap = limits
        if "distal" in v:
            limits = np.broadcast_to(cap, q.shape).copy()
            for g in self.hand["flex"]:
                limits[g[1:]] *= v["distal"]
            cap = limits
        mode = v.get("mode", "clip")
        if mode == "lock":
            target = self.anchor_q + np.clip(self.squeeze, -cap, cap)
        elif mode == "ratchet":
            self.travel_max = np.where(
                (q - self.travel_max) * self.squeeze > 0, q, self.travel_max
            )
            target = self.travel_max + np.clip(d, -cap, cap)
        elif mode == "spring":
            target = q + np.clip(d, -cap, cap) + v.get("k", 0.5) * (self.anchor_q - q)
        else:
            target = q + np.clip(d, -cap, cap)
        goal += u * self.travel_gain * (np.clip(target, *self.hand["limits"]) - goal)

    def report(self):
        w, l, yaw, z = self.info
        return {
            "gain": round(float(self.gain), 4),
            "initial_gain": round(float(self.initial_gain), 4),
            "motion_mm": round(1000 * self.motion, 2),
            "slip_mm": round(1000 * self.slip, 2),
            "power": bool(self.power),
            "w": round(float(1000 * w)),
            "l": round(float(1000 * l)),
            "h": round(self.h * 1000),
            "depth": round(float(z * 1000), 1),
            "yaw": round(float(np.rad2deg(yaw)) % 360),
            "ik": round(self.error * 1000, 2),
            "feasible": bool(self.ok),
            "replanned": bool(self.replanned),
            "staged": bool(self.staged),
            "wide": bool(self.wide),
            "corrected": bool(self.corrected),
            "rod": bool(self.rod),
            "independent": self.independent,
            "bias": self.bias,
            "allow_tilt": bool(self.allow_tilt),
            "bearing": round(self.bearing, 2),
            "measured_entry": self.actual_entry,
            "measured_roll": self.actual_roll,
            "roll": self.roll,
            "entry": self.entry,
        }
