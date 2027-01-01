# [INPUT] 机械臂几何与末端姿态
# [OUTPUT] 逆解、夹爪开度和插值
# [POS] 共享运动学
# [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
"""Analytic vertical grasp for the SO-101 new-calibration follower. Angles are radians."""

from math import acos, asin, atan2, cos, hypot, pi, sin

import numpy as np

# From the shoulder, upper-arm, forearm and gripper transforms in the kit MJCF.
L1, L2 = hypot(28, 112.57), hypot(134.9, 5.2)
A1, A2 = atan2(112.57, 28), atan2(5.2, 134.9)
ROLL_ZERO = 2 * atan2(0.0172091, 0.706897)
CONTROL_HZ = 50
PARK = (58, 166, 67, 25, 17)


def ik(x, y, z, yaw=0):
    """Tip reference is (0, -0.18, -98.8) mm in the gripper, not its hinge."""
    x -= 0.18 * sin(yaw)
    y += 0.18 * cos(yaw)
    heading = atan2(y, x) + asin(0.1778 / hypot(x, y))
    r = hypot(x, y) * cos(heading - atan2(y, x)) - 30.3992
    h = z + 98.8 + 61.1 - 119
    return solve(r, h, heading, pi / 2, yaw - heading)


def solve(r, h, heading, pitch, roll):
    """Two-link solution, followed by the wrist pitch and roll."""
    elbow = acos((r * r + h * h - L1 * L1 - L2 * L2) / (2 * L1 * L2))
    alpha = atan2(h, r) + atan2(L2 * sin(elbow), L1 + L2 * cos(elbow))
    shoulder = A1 - alpha
    flex = A2 - alpha + elbow - shoulder
    return np.array(
        [-heading, shoulder, flex, pitch - shoulder - flex, roll + ROLL_ZERO]
    )


def opening(gap):
    # Contact plane of the moving jaw, 75.4 mm below its axis at zero angle.
    return asin((gap - 28.1) / hypot(75.4, 12.3)) + atan2(12.3, 75.4)


def target(x, y, z, width, slack=0, yaw=0):
    # Only one jaw moves. Offset the entire wrist during approach and release.
    dx = (width - 15.8) / 2 + max(slack, 0) / 2
    return np.r_[x - dx * cos(yaw), y - dx * sin(yaw), z, yaw, opening(width + slack)]


class Motion:
    def __init__(self, start):
        self.pose = start

    def move(self, stage, end, seconds):
        start = self.pose
        steps = round(CONTROL_HZ * seconds)
        previous = np.r_[ik(*start[:4]), start[4]]
        for i in range(1, steps + 1):
            u = i / steps
            p = start + (end - start) * (u * u * (3 - 2 * u))
            q = np.r_[ik(*p[:4]), p[4]]
            # 以最大关节位移分段，保留笛卡尔路径采样点。
            count = int(
                np.ceil(np.max(abs(q - previous)) * 4096 * CONTROL_HZ / (2 * pi * 210))
            )
            for j in range(1, max(count, 1)):
                yield stage, previous + (q - previous) * (j / count)
            yield stage, q
            previous = q
        self.pose = end

    def hold(self, stage, seconds):
        yield from self.move(stage, self.pose, seconds)
