"""Full surfaces in metres, with persistent object samples across frames."""

import numpy as np
import trimesh as tm


def sample_object(visual: tm.Trimesh, index: int) -> np.ndarray:
    """Sample the combined, scaled URDF visuals once in the object link frame."""
    return tm.sample.sample_surface(visual, 8192, seed=805 + index)[0].astype(
        np.float32
    )


def world_object(local_pc, rotation, position_m):
    """Apply the current body pose to row vectors, preserving their order."""
    return local_pc @ np.asarray(rotation, np.float32).reshape(3, 3).T + np.asarray(
        position_m, np.float32
    )


def bench(base: str):
    table = tm.creation.box((1.13, 0.92, 0.045)).apply_translation((0.355, 0, -0.0225))
    if base == "Table":
        return [table]
    if base != "Wall":
        raise ValueError("Expected Table or Wall")
    wall = tm.creation.box((0.04, 0.92, 0.90)).apply_translation((-0.24, 0, 0.405))
    return [table, wall]


def environment_pc(world_meshes):
    """Pass world-frame support geometry only. Reuse the result during the attempt."""
    return np.vstack(
        [tm.sample.sample_surface(m, 32768, seed=2026)[0] for m in world_meshes]
    ).astype(np.float32)
