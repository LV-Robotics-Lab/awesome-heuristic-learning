"""Independent paired runs. Keep Brian's Python runner, native renderer and scorer."""
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np
from inputs import inputs, reviewed, read, PAINTS, PROGRAMS, PINS


class Observer:
    def __init__(self, paint):
        self.paint = paint
        self.steps = 0
        self.calls = []
        self.ctrl = sha256()
        self.rgb = sha256()
        self.q = sha256()

    def __call__(self, m, d):
        self.steps += 1
        self.ctrl.update(d.ctrl.astype("<f8", copy=False))
        if self.steps % 10 == 0:
            self.q.update(d.qpos.astype("<f8", copy=False))

    def on_frame(self, camera, frame):
        self.calls.append([self.steps, camera])
        self.rgb.update(bytes([camera]))
        self.rgb.update(frame.tobytes())


def emit(row):
    print(json.dumps(row, separators=(",", ":"), allow_nan=False), flush=True)


def run(brian, rgb, green, selected, *, paints=PAINTS, revisions=PROGRAMS, observer=Observer, write=emit):
    _, rows = inputs(brian, rgb)
    from benchmark import scene
    from benchmark.glyphs import COLORS

    edits = reviewed(green)
    programs = {}
    for edit in revisions:
        script = read(rgb / "compact.py", PINS["baseline"]) if edit == "yq" else edits[f"edits/{edit}.py"]
        namespace = {"__name__": "program"}
        exec(compile(script, "program.py", "exec"), namespace)
        programs[edit] = namespace["policy"]

    class Painted(scene.Scene):
        def __init__(self, row, observer):
            super().__init__(row, observer)
            m, d = self.m, self.d
            for glyph, paint in zip("JEPA", observer.paint):
                mask = m.geom_bodyid == m.body(glyph).id
                assert mask.any() and np.all(m.geom_rgba[mask] == np.float32(COLORS[glyph]))
                m.geom_rgba[mask] = COLORS[paint]
            observer.initial = sha256(b"".join(
                np.asarray(x, "<f8").tobytes() for x in
                [d.qpos, d.qvel, d.ctrl, m.cam_pos, m.geom_friction, m.body_mass, m.body_inertia, self.trigger]
            )).hexdigest()

    original = scene.Scene
    scene.Scene = Painted
    try:
        for layout, row in rows.items():
            if selected and layout not in selected:
                continue
            for paint in paints:
                for edit, policy in programs.items():
                    obs = observer(paint)
                    result = scene.run(row, policy, obs)
                    write(dict(layout=layout, paint=paint, edit=edit, result=result,
                               steps=obs.steps, calls=obs.calls, initial=obs.initial,
                               actions=obs.ctrl.hexdigest(), rgb=obs.rgb.hexdigest(),
                               qpos=obs.q.hexdigest()))
    finally:
        scene.Scene = original


if __name__ == "__main__":
    run(*map(Path, sys.argv[1:4]), list(map(int, sys.argv[4:])))
