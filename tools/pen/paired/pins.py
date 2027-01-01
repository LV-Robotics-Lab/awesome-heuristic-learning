"""Check the source digests before importing any external program."""
from hashlib import sha256
from pathlib import Path
import json
import platform
import sys

ROOT = Path(__file__).resolve().parent
PINS = json.loads((ROOT / "pins.json").read_text())


def verify(name, root):
    for file, digest in PINS[name].items():
        if sha256((root / file).read_bytes()).hexdigest() != digest:
            raise ValueError(f"{root / file} has changed")


def version():
    import numpy
    import mujoco
    assert sys.version_info[:2] == (3, 12)
    assert (numpy.__version__, mujoco.__version__) == ("2.2.6", "3.15.0")
    return dict(system=platform.system(), machine=platform.machine(), python=platform.python_version(),
                numpy=numpy.__version__, mujoco=mujoco.__version__)


def stage(work, unitree):
    verify("unitree", unitree)
    folder = work / "unitree"
    folder.mkdir(exist_ok=True, parents=True)
    for name in PINS["unitree"]:
        data = (unitree / name).read_bytes()
        if name == "eval.py":
            # Conan's report used CRLF in the otherwise identical eval.py.
            data = data.replace(b"\n", b"\r\n")
        dest = folder / name
        if not dest.exists():
            dest.write_bytes(data)
        assert dest.read_bytes() == data


def monitor(evaluator, callback):
    evaluator = evaluator.resolve()
    m = sys.monitoring
    tool = m.PROFILER_ID

    def on_return(code, offset, result):
        if code.co_name == 'evaluate' and Path(code.co_filename).resolve() == evaluator:
            args = sys._getframe(1).f_locals
            assert args["substeps"] == 4 and "hits" in args
            assert not args["d"].warning.number.any()
            callback(args)

    class Context:
        def __enter__(self):
            m.use_tool_id(tool, "release-audit")
            m.register_callback(tool, m.events.PY_RETURN, on_return)
            m.set_events(tool, m.events.PY_RETURN)

        def __exit__(self, *args):
            m.set_events(tool, 0)
            m.register_callback(tool, m.events.PY_RETURN, None)
            m.free_tool_id(tool)
    return Context()


def capture(args):
    """Compact measurements and command hashes. No stored solution trajectories."""
    import numpy as np
    a = args["targets"]
    intro = len(args["intro"])
    trajectory = args["trajectory"]
    n = len(trajectory) - 1
    assert n % 4 == 0 and np.isfinite(trajectory).all()
    samples = [0, 200, 2000, 2200, 6000, 12000]
    if n > 12000:
        samples.extend([120000, 720000, n])
    return dict(eye=args["eye"], floor=int(args["hits"][0]) if len(args["hits"]) else None,
                touch=bool(args["touched"]), steps=n, intro=intro,
                commands=sha256(a.astype("<f8", copy=False).tobytes()).hexdigest(),
                samples={k: trajectory[k].tolist() for k in samples})
