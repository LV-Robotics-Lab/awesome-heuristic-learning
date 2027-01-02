"""Reference run with upstream Python files, native MuJoCo and no statement instrumentation."""
import contextlib
import json
import sys
import tempfile
from pathlib import Path

import mujoco  # Use the native bindings before adding the web adapter directory.
import numpy
import shapely
from pack import COMMIT

LAB = Path(__file__).resolve().parents[2] / "docs" / "lab" / "push-alphabet"
sys.path.insert(0, str(LAB))
from bridge import prepare


def reference(path, word, seed, budget):
    import subprocess
    root = Path(path).resolve()
    assert subprocess.check_output(["git", "-C", root, "rev-parse", "HEAD"], text=True).strip() == COMMIT
    subprocess.run(["git", "-C", root, "diff", "--quiet", COMMIT], check=True)
    preview = prepare(root)
    samples = []
    original = preview.tw.PreviewWorld.step_frames

    def step_frames(self, frames):
        original(self, frames)
        samples.append([self.time, *self.data.qpos.tolist(), *self.tip(0).tolist(), *self.tip(1).tolist(),
                        *self.speeds().tolist()])

    preview.tw.PreviewWorld.step_frames = step_frames
    with tempfile.TemporaryDirectory() as out, contextlib.redirect_stdout(sys.stderr):
        result = preview.preview(word, seed, Path(out), budget, video=False)
    if result["error"]:
        raise RuntimeError(result["error"])
    result.pop("wall_s")
    return dict(summary=result, samples=samples, versions=dict(
        python=sys.version.split()[0], mujoco=mujoco.__version__, shapely=shapely.__version__, numpy=numpy.__version__))


if __name__ == "__main__":
    print(json.dumps(reference(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))))
