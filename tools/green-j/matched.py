"""Create temporary inputs for a controller-only numerical comparison.

The renderer observer copies clean image bytes before the benchmark noise
stage. No image, target or trajectory from this tool is part of the site.
"""
from hashlib import sha256
import json
from pathlib import Path
import sys
from unittest.mock import patch

import mujoco as mj
from native import Observer, run


def capture(brian, rgb, green, out):
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise ValueError("Choose an empty private scratch folder")
    render = mj.Renderer.render
    frames = bytearray()
    targets = bytearray()
    checks = []

    def record(self, *args, **kwargs):
        pixels = render(self, *args, **kwargs)
        assert pixels.shape == (240, 320, 3) and pixels.dtype.name == "uint8"
        frames.extend(pixels.tobytes())
        return pixels

    class Probe(Observer):
        def __call__(self, m, d):
            super().__call__(m, d)
            targets.extend(d.ctrl.astype("<f8", copy=False).tobytes())

    def save(row):
        name = f'{row["layout"]}-{row["edit"]}'
        assert sha256(targets).hexdigest() == row["actions"]
        assert len(frames) == 230400 * len(row["calls"])
        (out / (name + ".rgb")).write_bytes(frames)
        (out / (name + ".f64")).write_bytes(targets)
        checks.append({**row, "clean": sha256(frames).hexdigest()})
        frames.clear()
        targets.clear()

    with patch.object(mj.Renderer, "render", record):
        run(brian, rgb, green, [84, 6], paints=["EPJA"], observer=Probe, write=save)
    assert len(checks) == 18
    (out / "manifest.json").write_text(json.dumps(checks))


if __name__ == "__main__":
    capture(*map(Path, sys.argv[1:5]))
