"""Frozen profiles and the development-time adaptation search space."""

import copy
import json
from pathlib import Path


def read(name):
    return json.loads(Path(__file__).with_name(name).read_text())


def program(profile="shared", cell=None):
    if profile == "few":
        steps = read("few.json")[cell]
        cfg = candidates(program())[steps[0]]
        return variants(cfg)[steps[1]] if len(steps) > 1 else cfg
    return read(
        {
            "shared": "tri.json",
            "a063": "frozen.json",
            "a076": "a076.json",
            "wuji": "wuji.json",
        }[profile]
    )


def change(base, **edits):
    c = copy.deepcopy(base)
    for k, v in edits.items():
        if k in ("dx", "dy", "dz"):
            c[k] += v * 0.001
        elif k in ("thumb_draw", "open_delta"):
            c.setdefault("fit", {})[k] = v
            c.setdefault("override", {})[k] = v
        elif k in c:
            c[k] = v
        else:
            c.setdefault("override", {})[k] = v
    return c


def candidates(base):
    return dict(
        zero=base,
        low=change(base, pitch=18, dx=-2, dz=1),
        high=change(base, pitch=30, dz=1),
        lead=change(base, thumb_lead=-4, pressure=0.017, hold_gain=0.035),
        near=change(base, dx=3, dy=3, dz=2, rank_weight=0.15),
        inward=change(base, dx=9, dy=7, open_delta=0.38, thumb_draw=0.4, steep=68),
        deep=change(
            base,
            dx=16,
            dy=12,
            open_delta=0.72,
            thumb_draw=0.25,
            steep=73,
            hold_gain=0.035,
        ),
        gentle=change(base, dx=-4, dy=-3, dz=-2, pitch=21, thumb_lead=3),
    )


def make(src, pitch=30, x=0, y=0, z=0, start=None, span=0.24, seat=None, **edits):
    c = copy.deepcopy(src)
    c.update(
        pitch=pitch,
        dx=c["dx"] + 0.001 * x,
        dy=c["dy"] + 0.001 * y,
        dz=c["dz"] + 0.001 * z,
    )
    r = c["geometry_rule"]
    if start is not None:
        r.update(start=start, span=span)
    if seat:
        r["seat"] = dict(mode="spring", at=seat[0], cap=seat[1], k=seat[2])
    c.setdefault("override", {}).update(edits)
    return c


def variants(c):
    return dict(
        old=c,
        tilt34=make(c, 34, z=1),
        tilt38=make(c, 38, z=2),
        tilt43=make(c, 43, z=4),
        reach=make(c, 34, x=5, y=4, z=2),
        near=make(c, 32, x=-4, y=-3, z=-2),
        draw=make(c, 32, start=0.145, span=0.26),
        wider=make(c, 32, start=0.08, span=0.23),
        soft=make(c, 33, start=0.18, span=0.35, seat=(32, 0.068, 0.36)),
        delay=make(c, 32, seat=(39, 0.09, 0.32), thumb_lead=4),
        low=make(c, 32, z=-5, thumb_lead=-3),
        early=make(c, 34, thumb_lead=5, z=1),
        up=make(c, 33, z=6, steep=80),
        light=make(c, 30, start=0.21, span=0.42, seat=(32, 0.078, 0.42)),
    )
