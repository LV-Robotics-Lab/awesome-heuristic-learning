# Copyright (c) 2026 Yuxi Liu (SuperMimic-Reproduced)
# SPDX-License-Identifier: MIT
import numpy as np


def quat_rotate_inverse(q_wxyz: np.ndarray, v: np.ndarray) -> np.ndarray:
    """R(q)^T v for a unit quaternion (w, x, y, z)."""
    w, xyz = q_wxyz[0], q_wxyz[1:]
    t = 2.0 * np.cross(xyz, v)
    return v - w * t + np.cross(xyz, t)


def projected_gravity(q_wxyz: np.ndarray) -> np.ndarray:
    return quat_rotate_inverse(q_wxyz, np.array([0.0, 0.0, -1.0]))
