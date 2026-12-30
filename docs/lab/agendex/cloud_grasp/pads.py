"""Palm coordinates, opposing pad IK and flexion from anonymous robot geometry."""

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as R


def unit(x):
    n = np.linalg.norm(x)
    if n < 1.0e-8:
        raise ValueError("Degenerate digit axis")
    return x / n


def geometry(nodes, limits):
    lo, hi = limits.T
    sign = np.where(-lo > hi, -1.0, 1.0)
    zero = []
    paths = []
    for k, (parent, off, j, axis, v) in enumerate(nodes):
        zero.append(np.eye(4) if parent < 0 else zero[parent] @ off)
        paths.append(
            ([] if parent < 0 else paths[parent]) + ([k] if j is not None else [])
        )
    roots = sorted({p[0] for p in paths if p})
    digits = []
    for root in roots:
        branch = [p for p in paths if p and p[0] == root]
        path = max(branch, key=len)
        if not all(p == path[: len(p)] for p in branch):
            raise ValueError("Expected independent digit chains")
        last = path[-1]
        z = zero[last]
        bone = next(
            z[:3, 3] - zero[i][:3, 3]
            for i in reversed(path[:-1])
            if np.linalg.norm(z[:3, 3] - zero[i][:3, 3]) > 0.002
        )
        pieces = []
        for k, p in enumerate(paths):
            v = nodes[k][4]
            if p == path and v is not None:
                T = np.linalg.inv(z) @ zero[k]
                pieces.append(v @ T[:3, :3].T + T[:3, 3])
        verts = np.concatenate(pieces)
        ray = unit(verts[np.linalg.norm(verts, axis=1).argmax()])
        proj = verts @ ray
        tip = verts[proj > proj.max() - 0.004].mean(0)
        patch = tip - 0.007 * unit(tip)
        idx = np.array([nodes[k][2] for k in path])
        axes = np.array([unit(zero[k][:3, :3] @ nodes[k][3]) for k in path])
        digits.append((idx, axes, unit(bone), z[:3, 3], path, patch))
    a = np.stack([d[1][-1] * sign[d[0][-1]] for d in digits])
    b = np.stack([d[2] for d in digits])
    opp = int(np.argmin((a @ a.T + b @ b.T).sum(1)))
    lateral = unit(np.delete(a, opp, axis=0).sum(0))
    order = [opp] + sorted(
        (i for i in range(len(digits)) if i != opp),
        key=lambda i: -digits[i][3] @ lateral,
    )
    middle = order[2]
    y = a[middle]
    x = unit(np.cross(y, b[middle]))
    C = np.stack([x, y, np.cross(x, y)], 1)
    palm = nodes[0][1].copy()
    palm[:3, :3] = palm[:3, :3] @ C
    thumb = digits[opp][0]
    flex = [digits[i][0][abs(digits[i][1] @ y) > 0.90] for i in order[1:]]

    def pad(i, q):
        _idx, _, _, _, path, point = digits[i]
        t = np.eye(4)
        prev = np.eye(4)
        for k, angle in zip(path, q, strict=True):
            t = t @ np.linalg.solve(prev, zero[k])
            t[:3, :3] = t[:3, :3] @ R.from_rotvec(nodes[k][3] * angle).as_matrix()
            prev = zero[k]
        return C.T @ (t[:3, 3] + t[:3, :3] @ point)

    def pads(q):
        return np.stack([pad(i, q[digits[i][0]]) for i in order])

    scale = pads(np.zeros(len(lo)))[2, 2] / 0.208
    if scale <= 0:
        raise ValueError("Invalid reach")

    def thumb_ik(target, ref=None):
        l, h = lo[thumb], hi[thumb]

        def cost(u):
            return np.r_[
                (pad(opp, u) - target) * 1000, 2.8 * u if ref is None else 4 * (u - ref)
            ]

        seeds = (
            [
                np.clip(np.zeros_like(l), l, h),
                0.5 * (l + h),
                0.8 * h + 0.2 * l,
                0.8 * l + 0.2 * h,
            ]
            if ref is None
            else [ref]
        )
        return min(
            (least_squares(cost, s, bounds=(l, h), max_nfev=65) for s in seeds),
            key=lambda r: r.cost,
        ).x

    def shape(t, a, b):
        q = np.zeros_like(lo)
        q[thumb] = t
        for f in flex:
            q[f[0]] = a
            if len(f) > 1:
                q[f[1:]] = b if len(f) == 2 else b * np.linspace(0.84, 0.49, len(f) - 1)
            q[f] *= sign[f]
        return np.clip(q, lo, hi)

    return palm, scale, pads, thumb_ik, shape, thumb, flex


def calibrate(nodes, limits, cfg):
    palm, scale, pads, thumb_ik, shape, thumb, flex = geometry(nodes, limits)
    poses = {}
    paths = {}
    axis_centers = {}
    aperture = {}
    pitch = np.deg2rad(cfg["pitch"])
    forward = np.array([-np.sin(pitch), 0.0, np.cos(pitch)])
    for thin in [False, True]:
        a = thumb_ik(
            scale
            * np.array(
                [0.131, 0.022 + cfg["ty"], (0.035 if thin else 0.056) + cfg["oz"]]
            )
        )
        b = thumb_ik(
            scale * np.array([0.064 + cfg["tx"], 0.001 + cfg["ty"], 0.110 + cfg["tz"]]),
            a,
        )
        opened = shape(a, 0.24 if thin else 0.32, 0.45)
        curl = cfg["curl"]
        closed = shape(b, 1.12 + curl, 1.4 + curl)
        paths[thin] = np.stack(
            [pads(opened + (closed - opened) * f) for f in np.linspace(0.05, 1, 20)]
        )
        mid = pads(0.48 * opened + 0.52 * closed)
        group = mid[1:4].mean(0)
        gap = (group - mid[0]) @ forward
        aperture[thin] = float(gap)
        tight = np.clip((0.095 - gap / scale) / 0.045, 0, 1)
        early = pads(0.70 * opened + 0.30 * closed)
        axis_centers[thin] = 0.5 * (early[0, 1] + early[2, 1])
        poses[thin] = (opened, b, (mid[0] + group) * 0.5, tight)
    wrap_targets = {}
    draw = {}
    for key, (_, ref, _, _) in poses.items():
        deep = thumb_ik(scale * np.array([0.036, 0.002, 0.081]), ref)
        if abs(deep - ref).max() > 0.95:
            deep = thumb_ik(scale * np.array([0.052, -0.001, 0.094]), ref)
        wrap_targets[key] = deep
        before = pads(shape(ref, 1.0225, 1.3025))[0]
        after = pads(shape(deep, 1.8025, 1.9025))[0]
        draw[key] = float(max(0.0, before[2] - after[2]))
    return {
        "pad_fk": pads,
        "nodes": nodes,
        "wrap_targets": wrap_targets,
        "draw": draw,
        "axis_centers": axis_centers,
        "aperture": aperture,
        "palm": palm,
        "thumb": thumb,
        "scale": scale,
        "shape": shape,
        "poses": poses,
        "paths": paths,
        "flex": flex,
        "limits": limits.T,
    }
