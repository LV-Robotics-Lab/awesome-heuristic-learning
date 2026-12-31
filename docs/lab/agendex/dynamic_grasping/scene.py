"""Dynamic support geometry, free-body simulation and point-only observation."""

import xml.etree.ElementTree as ET
from dataclasses import dataclass
from functools import lru_cache, partial

import mujoco as mj
import numpy as np
import trimesh as tm
from scipy.spatial.transform import Rotation as R

from cloud_grasp.clouds import environment_pc, world_object
from simulation.rollout import compile_model, enable_interdigit, fmt

X = 0.51
WIDTH = 0.44
END = 0.42
RADIUS = 0.36
DEPTH = 0.125
BASE = 0.018
TOP = 0.058
SPEED = 0.125
HZ = 120
LAST = 480
N = 20
SECTORS = 64
SCENES = ("belt", "bowl")


@dataclass(frozen=True)
class Layout:
    radius: float = RADIUS
    depth: float = DEPTH
    width: float = WIDTH
    half: float = END
    speed: float = SPEED


DEFAULT = Layout()


def sample_layout(seed):
    rng = np.random.default_rng(seed)
    return Layout(
        rng.integers(64, 77) / 200,
        rng.integers(100, 151) / 1000,
        rng.integers(40, 53) / 100,
        rng.integers(76, 91) / 200,
        rng.integers(90, 151) / 1000,
    )


def surface(rad, g=DEFAULT):
    return BASE + g.depth * (rad / g.radius) ** 2


@lru_cache(16)
def shell(g):
    a = np.arange(SECTORS) * 2 * np.pi / SECTORS
    radial = np.linspace(0, g.radius, N + 1)
    top = np.zeros((N + 1, SECTORS, 3))
    top[:, :, :2] = radial[:, None, None] * np.stack([np.cos(a), np.sin(a)], axis=1)
    top[:, :, 2] = surface(radial, g)[:, None]
    lower = top.copy()
    lower[:, :, 2] = np.maximum(0, top[:, :, 2] - 0.024)
    return top, lower


def bowl_collision(world, assets, g):
    top, lower = shell(g)
    for j in range(N):
        vertices = np.vstack(
            [ring[j : j + 2, :2, :].reshape(-1, 3) for ring in (top, lower)]
        )
        name = f"ring{j}"
        ET.SubElement(
            assets, "mesh", name=name, vertex=fmt(np.unique(vertices, axis=0))
        )
        for k in range(SECTORS):
            ET.SubElement(
                world,
                "geom",
                name=f"{name}_{k}",
                type="mesh",
                mesh=name,
                pos=fmt([X, 0, 0]),
                euler=fmt([0, 0, k * 2 * np.pi / SECTORS]),
                contype="2",
                conaffinity="5",
                priority="2",
                friction=".024 .0001 .00001",
                condim="3",
                solref=".005 1",
            )


def configure(kind, g, world, assets):
    sub = ET.SubElement

    def solid(parent, pos, size, angle=0, mu=0.8, name="deck"):
        sub(
            parent,
            "geom",
            name=name,
            type="box",
            contype="2",
            conaffinity="5",
            priority="2",
            pos=fmt(pos),
            size=fmt(np.array(size) * 0.5),
            euler=fmt([angle, 0, 0]),
            friction=f"{mu} .0001 .00001",
            condim="3",
            solref=".005 1",
        )

    if kind == "belt":
        body = sub(world, "body", name="conveyor", gravcomp="1")
        sub(body, "joint", name="drive", type="slide", axis="0 -1 0")
        sub(body, "inertial", pos=fmt([X, 0, TOP / 2]), mass="100", diaginertia="6 2 8")
        solid(body, [X, 0, TOP / 2], [g.width, 2 * g.half, TOP])
    elif kind == "bowl":
        bowl_collision(world, assets, g)
    else:
        raise ValueError(kind)


@lru_cache(16)
def deck(kind, g=DEFAULT):
    if kind == "belt":
        return tm.creation.box([g.width, 2 * g.half, TOP]).apply_translation(
            [X, 0, TOP / 2]
        )
    if kind != "bowl":
        raise ValueError(kind)
    top, lower = shell(g)
    vertices = np.vstack([top, lower[::-1]]).reshape(-1, 3)
    faces = []
    for j in range(2 * N + 1):
        for k in range(SECTORS):
            p = j * SECTORS + k
            q = j * SECTORS + (k + 1) % SECTORS
            if j > 0:
                faces.append([p, q, q + SECTORS])
            if j < 2 * N:
                faces.append([p, q + SECTORS, p + SECTORS])
    m = tm.Trimesh(vertices, faces).apply_translation([X, 0, 0])
    m.fix_normals()
    assert m.is_volume
    return m


@lru_cache(16)
def environment(kind, g=DEFAULT):
    pts = environment_pc([deck(kind, g)])
    pts.flags.writeable = False
    return pts


def spawn(obj, kind, g=DEFAULT):
    """Place the collision hulls with 0.4 mm clearance above the faceted support."""
    if kind not in SCENES:
        raise ValueError(kind)
    pts = np.vstack([v for k, v in obj.items() if k.startswith("h")])
    r = R.from_quat(np.roll(obj["quat"], -1))
    y = min(g.speed * LAST / HZ / 2, g.half - 0.018 - np.ptp(r.apply(pts)[:, 1]) / 2)
    if kind == "belt" and np.ptp(r.apply(pts)[:, 0]) > g.width - 0.01:
        r = R.from_euler("z", np.pi / 2) * r
        y = min(
            g.speed * LAST / HZ / 2, g.half - 0.018 - np.ptp(r.apply(pts)[:, 1]) / 2
        )
    if kind == "bowl":
        for y in np.linspace(0.216, 0, 55):
            tilted = R.from_euler("x", np.arctan(2 * g.depth * y / g.radius**2)) * r
            p = tilted.apply(pts)
            offset = np.array([0, y]) - (p.max(0) + p.min(0))[:2] / 2
            radial = np.linalg.norm(p[:, :2] + offset, axis=1)
            if radial.max() <= g.radius - 0.020:
                break
        else:
            raise ValueError("Object exceeds bowl radius")
        r = tilted
        xy = offset + [X, 0]
        rs = np.linspace(0, g.radius, N + 1)
        z = np.max(
            np.interp(radial / np.cos(np.pi / SECTORS), rs, surface(rs, g)) - p[:, 2]
        )
    else:
        p = r.apply(pts)
        xy = np.array([X, y]) - (p.max(0) + p.min(0))[:2] / 2
        z = TOP - p[:, 2].min()
    return dict(obj, xyz=np.r_[xy, z + 0.0004], quat=np.roll(r.as_quat(), 1))


class Scene:
    def __init__(self, s, obj, kind, g=DEFAULT):
        self.layout = g
        self.kind = kind
        obj = spawn(obj, kind, g)
        self.cloud = obj["cloud"]
        m, self.addr, self.target, self.first = compile_model(
            s, obj, add_support=partial(configure, kind, g)
        )
        enable_interdigit(m, self.first, s)
        self.env = environment(kind, g)
        self.m = m
        self.d = d = mj.MjData(m)
        d.qpos[self.addr] = d.ctrl[:] = np.r_[s["home"], np.zeros(m.nu - 7)]
        if kind == "belt":
            self.drive = d.joint("drive")
        mj.mj_forward(m, d)

    def object_xyz(self) -> np.ndarray:
        return world_object(
            self.cloud, self.d.xmat[self.target], self.d.xpos[self.target]
        )

    def step(self, controls=None):
        """Advance four substeps, resetting homogeneous belt travel but preserving velocity."""
        d = self.d
        if controls is not None:
            d.ctrl[:] = controls
        for _ in range(4):
            if self.kind == "belt":
                self.drive.qpos[:] = 0
                self.drive.qvel[:] = self.layout.speed
            mj.mj_step(self.m, d)
        if self.kind == "belt":
            self.drive.qpos[:] = 0
        mj.mj_forward(self.m, d)
