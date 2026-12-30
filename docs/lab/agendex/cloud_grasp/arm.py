"""Batch inverse kinematics across yaw and approach direction, with arbitrary base and joint axes."""

import numpy as np
from scipy.spatial.transform import Rotation as R


class Arm:
    def __init__(self, robot, palm):
        self.base = robot["base"]
        self.tool = robot["tool"] @ palm
        self.axes = robot["axes"]
        self.offsets = robot["offsets"]
        self.lo, self.hi = robot["limits"]
        self.K = np.cross(np.eye(3), self.axes[:, None, :])
        self.K2 = self.K @ self.K

    def fk(self, q):
        q = np.atleast_2d(q)
        frames = np.broadcast_to(self.base, (len(q), 4, 4))
        rot = (
            np.eye(3)
            + np.sin(q)[..., None, None] * self.K
            + (1 - np.cos(q))[..., None, None] * self.K2
        )
        joints = []
        axes = []
        for i, offset in enumerate(self.offsets):
            frames = frames @ offset
            joints.append(frames[:, :3, 3])
            axes.append(frames[:, :3, :3] @ self.axes[i])
            frames[:, :3, :3] = frames[:, :3, :3] @ rot[:, i]
        m = frames @ self.tool
        x = m[:, :3, 3]
        pos = np.stack(joints, 1)
        a = np.stack(axes, 1)
        jac = np.concatenate([np.cross(a, x[:, None] - pos), a], axis=2).transpose(
            0, 2, 1
        )
        return x, m[:, :3, :3], jac, pos

    def ik(self, seed, pos, rot, iters=28):
        q = np.atleast_2d(seed).copy()
        for _ in range(iters):
            x, r, j, _ = self.fk(q)
            err = np.c_[pos - x, R.from_matrix(rot @ r.transpose(0, 2, 1)).as_rotvec()]
            if abs(err).max() < 0.00008:
                break
            jt = j.transpose(0, 2, 1)
            d = (jt @ np.linalg.solve(j @ jt + 0.001 * np.eye(6), err[..., None]))[
                :, :, 0
            ]
            q = np.clip(
                q + d / np.maximum(1.0, abs(d).max(1, keepdims=True) / 0.22),
                self.lo + 0.015,
                self.hi - 0.015,
            )
        return q

    def check(self, q, pos, rot):
        x, r, _, joints = self.fk(q)
        return np.linalg.norm(pos - x, axis=1) + 0.1 * np.linalg.norm(
            rot - r, axis=(1, 2)
        ), joints
