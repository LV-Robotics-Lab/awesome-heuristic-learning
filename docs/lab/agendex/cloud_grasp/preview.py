"""Planning dynamics built from the observed cloud, estimated table and robot calibration."""

import xml.etree.ElementTree as ET
import numpy as np
import mujoco as mj
from scipy.spatial.transform import Rotation as R
from scipy.spatial import ConvexHull, QhullError
import copy


def fmt(x):
    return " ".join("%.10g" % n for n in np.ravel(x))


def pose(t):
    return dict(
        pos=fmt(t[:3, 3]), quat=fmt(np.roll(R.from_matrix(t[:3, :3]).as_quat(), 1))
    )


def build(robot, cloud, floor, density):
    nodes = robot["cal"]["pads"]["nodes"]
    hull = ConvexHull(cloud)
    pts = cloud[hull.vertices].astype(float)
    center = 0.5 * (pts.max(0) + pts.min(0))
    ext = np.ptp(pts, axis=0)
    mass = float(np.clip(density * hull.volume, 0.015, 0.65))
    diag = (np.sum(ext**2) - ext**2) * mass / 14.0
    spec = dict(
        robot,
        nodes=nodes,
        hl=robot["cal"]["pads"]["limits"].T,
        bench=[(np.array([*center[:2], floor - 0.025]), np.array([1.0, 1.0, 0.05]))],
    )
    root = ET.Element("mujoco")
    sub = ET.SubElement
    sub(
        root, "compiler", angle="radian", inertiafromgeom="false", balanceinertia="true"
    )
    sub(
        root,
        "option",
        timestep=str(1 / 480),
        integrator="implicitfast",
        cone="elliptic",
        iterations="25",
        tolerance="1e-8",
        impratio="5",
    )
    sub(
        sub(root, "default"),
        "geom",
        friction="1.0 0.003 0.0001",
        condim="4",
        solref=".006 1",
        solimp=".95 .99 .001",
        density="0",
    )
    assets = sub(root, "asset")
    world = sub(root, "worldbody")
    controls = sub(root, "actuator")

    def mesh(body, v, kind=1, **kw):
        if v is None:
            return
        name = "m" + str(len(assets))
        sub(assets, "mesh", name=name, vertex=fmt(v))
        sub(
            body,
            "geom",
            type="mesh",
            mesh=name,
            contype=str(kind),
            conaffinity=str(7 - kind),
            **kw,
        )

    def link(parent, t, name, v, mass):
        b = sub(parent, "body", name=name, gravcomp="1", **pose(t))
        if mass:
            com = v.mean(0) if v is not None else np.zeros(3)
            size = np.ptp(v, axis=0) if v is not None else np.full(3, 0.01)
            inertia = (np.sum(size**2) - size**2) * mass / 12 + 1.0e-7
            sub(b, "inertial", pos=fmt(com), mass=str(mass), diaginertia=fmt(inertia))
        mesh(b, v)
        return b

    def servo(b, k, axis, limits):
        arm = k < len(spec["home"])
        name = "q" + str(k)
        kp, kv, torque, rotor = (2800, 65, 85, 0.12) if arm else (9, 0.12, 1.2, 0.00024)
        sub(
            b,
            "joint",
            name=name,
            axis=fmt(axis),
            range=fmt(limits),
            damping=str(kv),
            armature=str(rotor),
        )
        sub(
            controls,
            "position",
            name=name,
            joint=name,
            kp=str(kp),
            forcerange=fmt([-torque, torque]),
            ctrlrange=fmt(limits),
        )

    for surface, ext in spec["bench"]:
        sub(
            world,
            "geom",
            type="box",
            contype="2",
            conaffinity="5",
            size=fmt(ext / 2),
            pos=fmt(surface),
            friction=".65 .003 .0001",
        )
    b = link(world, spec["base"], "base", None, 0)
    for k, t in enumerate(spec["offsets"]):
        b = link(b, t, "arm" + str(k), None, 2.0 if k < 4 else 0.7)
        servo(b, k, spec["axes"][k], spec["limits"][:, k])
    socket = sub(b, "body", name="socket", **pose(spec["tool"]))
    bodies = []
    for n, (parent, t, index, axis, v) in enumerate(spec["nodes"]):
        body = link(
            socket if parent < 0 else bodies[parent],
            t,
            "digit" + str(n),
            v,
            0.35 if n == 0 else 0.018,
        )
        bodies.append(body)
        if index is not None:
            servo(body, index + len(spec["home"]), axis, spec["hl"][index])

    target = sub(world, "body", name="proxy", pos=fmt(center))
    sub(target, "freejoint")
    sub(target, "inertial", pos="0 0 0", mass=fmt(mass), diaginertia=fmt(diag))
    mesh(target, pts - center, kind=4, friction=".65 .003 .0001")
    m = mj.MjModel.from_xml_string(ET.tostring(root, encoding="unicode"))
    addr = np.array([m.joint("q" + str(k)).qposadr[0] for k in range(m.nu)])
    roots = []
    for k, (parent, _, index, _, _) in enumerate(nodes):
        root = roots[parent] if parent >= 0 else -1
        roots.append(k if root < 0 and index is not None else root)
    bits = {root: 8 << j for j, root in enumerate(sorted(set(roots) - {-1}))}
    first = m.body("digit0").id
    for g, b in enumerate(m.geom_bodyid):
        if first <= b < first + len(nodes) and roots[b - first] >= 0:
            bit = bits[roots[b - first]]
            m.geom_contype[g] |= bit
            m.geom_conaffinity[g] |= sum(bits.values()) ^ bit
            m.body_contype[b] |= bit
            m.body_conaffinity[b] |= sum(bits.values()) ^ bit
    return m, addr, center, cloud[::16].astype(float) - center


def predict(model, plan):
    if not plan.ok:
        return -1.0
    m, addr, center, local = model
    d = mj.MjData(m)
    c = copy.copy(plan)
    c.cmd = plan.cmd.copy()
    c.applied = plan.applied.copy()
    d.qpos[addr] = d.ctrl[:] = c.cmd[133]
    mj.mj_forward(m, d)
    anchor = None
    score = 1.0
    for t in range(134, 421):
        pos = d.xpos[-1]
        if t in (c.start, c.start + 23) or (c.tune.get("slip") and t >= c.grip):
            points = local @ d.xmat[-1].reshape(3, 3).T + pos
            points += pos - points.mean(0) + c.ref - center
        else:
            points = None
        q = d.qpos[addr]
        action = c.step(t, points, None, q)
        if t in (265, 310, 355, 390, 420):
            x, r, *_ = c.arm.fk(q[: c.n])
            rel = (pos - x[0]) @ r[0]
            if t == 265:
                anchor = rel
            shift = np.linalg.norm(rel - anchor)
            score = min(score, 1.0 - shift / 0.06)
            if t >= 355 and pos[2] - center[2] < 0.112:
                return -0.5
        d.ctrl[:] = action
        mj.mj_step(m, d, nstep=4)
    return score


def select(plan, robot, points, env, home, options):
    try:
        model = build(robot, points, plan.floor, options.get("density", 540))
    except (ValueError, QhullError):
        return
    quality = predict(model, plan)
    if "high" in options and plan.h >= options.get("cut", 0.08):
        options = dict(options, **options["high"])
    if quality >= options.get("safe", 0.65):
        return
    best = plan
    for delta in options["edits"]:
        cfg = copy.deepcopy(plan.original_cfg)
        cfg.pop("preview")
        delta = dict(delta)
        if "seat" in delta:
            seat = delta.pop("seat")
            if seat:
                cfg["geometry_rule"]["seat"] = seat
            else:
                cfg["geometry_rule"].pop("seat", None)
        for key in ("diversity", "follow"):
            if key in delta:
                cfg[key] = delta.pop(key)
        cfg["geometry_rule"]["curve"].update(delta)
        candidate = type(plan)(robot, cfg)
        candidate.plan(points, env, home)
        value = predict(model, candidate)
        if value > quality + options.get("margin", 0.12):
            best, quality = candidate, value
        if quality >= options.get("safe", 0.65):
            break
    if best is not plan:
        plan.__dict__.update(best.__dict__)
