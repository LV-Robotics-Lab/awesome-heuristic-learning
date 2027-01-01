"""Run the Rust VM and Weng Python against the very same real evaluator input.

Both programs are evaluated independently. The --python run uses the original
evaluator without interception. In the Noesis run the only substitution is
the callable which returns one 48-row array to eval.py.
"""
from argparse import ArgumentParser
import ctypes as ct
from hashlib import sha256
import importlib.util
import json
import math
from pathlib import Path
from runpy import run_path
import sys
from time import monotonic
from unittest.mock import patch

import numpy as np
import mujoco

from pins import verify, version, monitor, capture

SMALL = range(845230, 845358)
FRESH = range(1845230, 1846254)
ALL = [*SMALL, *FRESH]


def cpu(root):
    spec = importlib.util.spec_from_file_location("pen_eval", root / "eval.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def world(root, thick):
    with np.load(root / "scene.npz") as src:
        blob = src["mjb_thick" if thick else "mjb"].tobytes()
        m = mujoco.MjModel.from_binary_path("hand.mjb", {"hand.mjb": blob})
        return m, mujoco.MjData(m), (src["static"], src["dynamic"], src["speed"].item())


def sha(angles):
    return sha256(np.ascontiguousarray(angles, dtype="<f8").tobytes()).hexdigest()


class VirtualMachine:
    def __init__(self, checkout, binary, thick):
        lib = self.lib = ct.CDLL(str(binary))
        lib.create.restype = ct.c_void_p
        self.job = ct.c_void_p(lib.create())
        lib.release.restype = None
        for name, t, n in [
            ("source", ct.c_uint8, 324), ("binary", ct.c_uint8, 320),
            ("weights", ct.c_uint8, 176), ("eye", ct.c_double, 6),
            ("fields", ct.c_double, 32), ("output", ct.c_double, 48*22),
        ]:
            raw = getattr(lib, name)
            raw.restype = ct.POINTER(t)
            setattr(self, name, np.ctypeslib.as_array(raw(self.job), shape=(n,)))
        f = checkout / "examples" / ("dex_pen_spin_thick.noe" if thick else "dex_pen_spin.noe")
        self.source[:] = np.frombuffer(f.read_bytes(), "u1")
        assert lib.prepare(self.job) == lib.pack(self.job) == 0
        cols, rows, bias, gain, tokens, params, ascii_size, size = self.fields[:8]
        assert (cols, rows, bias, gain, params) == (22, 8, -127, .014, 176)
        self.table = (self.weights.reshape((8, 22)).astype(float) + bias) * gain
        self.info = dict(bytes=f.stat().st_size, canonical=int(ascii_size), binary=int(size),
                         tokens=int(tokens), weights=int(params),
                         matrixSHA=sha256(self.weights.tobytes()).hexdigest(),
                         binarySHA=sha256(self.binary[:int(size)].tobytes()).hexdigest())

    def run(self, eye):
        self.eye[:] = eye
        assert self.lib.direct(self.job) == 0
        s = self.fields
        assert (s[16:24] == 6).all()
        assert s[9] <= s[10] <= s[11]
        key = lambda i: "%08x%08x" % (int(s[i]), int(s[i+1]))
        self.info.update(topology=key(12), fuel=int(s[9]), bound=int(s[10]))
        return self.output.copy().reshape((48, 22)), float(s[8]), key(14)

    def close(self):
        self.lib.release(self.job)


def phase(eye):
    return float(((eye[3]+1j*eye[4])**1e-6).imag * -15278875 - 139.94*eye[2]+18.299)


def predict(play, vm, eye):
    head, loop = play(eye)
    assert not head
    a = np.asarray(loop)
    b, raw, behavior = vm.run(eye)
    assert a.shape == b.shape == (48, 22)
    assert np.isfinite(b).all()
    expected = phase(eye)
    python_k, rust_k = math.floor(expected) % 48, math.floor(raw) % 48
    for start, output in ((python_k, a), (rust_k, b)):
        assert np.array_equal(output, vm.table[(np.arange(48)+start) % 48 // 6])
    delta = np.abs(a-b)
    meta = dict(ref=expected, rust=raw, refStart=python_k, rustStart=rust_k, behavior=behavior,
                refSHA=sha(a), rustSHA=sha(b), changed=int((delta > 0).any(axis=1).sum()),
                peak=float(delta.max()))
    return meta, b


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("unitree", type=Path)
    p.add_argument("library", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--seeds", nargs="+", type=int)
    p.add_argument("--python", action="store_true")
    p.add_argument("--wide", choices=["both", "yes", "no"], default="both")
    args = p.parse_args()
    root = args.unitree.resolve()
    verify("unitree", root)
    verify("noesis", args.checkout)
    info = version()
    seeds = args.seeds or ALL
    done = set()
    start = monotonic()
    if args.output.exists():
        for line in args.output.read_text().splitlines():
            r = json.loads(line)
            key = r["seed"], r["wide"]
            assert r["python"] == args.python and r["version"] == info and key not in done
            done.add(key)
    with args.output.open('a') as f:
        for wide in [False, True]:
            if args.wide not in ("both", "yes" if wide else "no"):
                continue
            policy = root / ("365b-thick.py" if wide else "365b.py")
            play = run_path(str(policy))['play']
            ev = cpu(root)
            m, d, friction = world(root, wide)
            vm = VirtualMachine(args.checkout, args.library.resolve(), wide)
            print("wide", wide, vm.info, flush=True)
            try:
                for seed in seeds:
                    if (seed, wide) in done:
                        continue
                    values = {}
                    proposal = {}

                    def control(eye):
                        audit, commands = predict(play, vm, eye)
                        proposal.update(audit)
                        return [], commands

                    def record(a):
                        values.update(capture(a))

                    with monitor(root / "eval.py", record):
                        if args.python:
                            passed, turns = ev.evaluate(m, d, friction, policy, seed, None)
                        else:
                            with patch.object(ev, "run_path", return_value={"play": control}):
                                passed, turns = ev.evaluate(m, d, friction, policy, seed, None)
                    if args.python:
                        proposal, _ = predict(play, vm, list(np.array(values["eye"])))
                    assert values["steps"] == 12000
                    assert values["commands"] == proposal["refSHA" if args.python else "rustSHA"]
                    assert passed == bool(values["touch"] and values["floor"] is None and turns >= 10)
                    row = dict(seed=seed, wide=wide, python=args.python, version=info, passed=bool(passed),
                               turns=float(turns), plan=proposal, vm=vm.info, **values)
                    f.write(json.dumps(row, separators=(',', ':'), allow_nan=False) + '\n')
                    f.flush()
                    done.add((seed, wide))
                    if len(done) <= 5 or len(done) % 32 == 0 or seed == seeds[-1] or proposal["changed"]:
                        print(len(done), seed, wide, passed, float(turns), proposal["changed"],
                              f"{monotonic()-start:.2f}s", flush=True)
            finally:
                vm.close()


if __name__ == "__main__":
    main()
