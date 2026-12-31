"""A local request/response stream. The browser compares a block while native waits."""
import base64
import contextlib
import ctypes as ct
import io
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np
from samples import ROOT, original, samples, sha
from build import FILES

HERE = Path(__file__).resolve().parent
CN = ROOT / "c99"
WEIGHTS = "f4b827df9771e8daea440415c61aa416f4fe629d8d7406b687724d4c6affbb17"
sys.path.insert(0, str(ROOT))
import bridge


def native(tmp, weights):
    assert sha(weights.read_bytes()) == WEIGHTS
    for name, digest in FILES.items():
        assert sha((CN / name).read_bytes()) == digest
    code = (HERE / "model.py.txt").read_bytes()
    assert sha(code) == "2d37343fa51d8aa53babc4f37cf05ee6f75c16696a39b0d36d24b967a2877d63"
    env = {"__file__": str(tmp / "model.py")}
    exec(compile(code, "model.py", "exec"), env)
    env["TEMPLATE"] = CN / "ww_esp32c3_xiaozhi.c.in"
    with contextlib.redirect_stdout(io.StringIO()):
        c = env["write_engine"](tmp, env["load_weights"](weights))
    lib = tmp / "detector.so"
    cc = os.environ.get("CC", "cc")
    subprocess.run([cc, "-std=c99", "-O2", "-fPIC", "-shared", "-I", CN,
                    c, HERE / "native.c", "-o", lib], check=True)
    baseline = ct.CDLL(str(lib)).baseline
    baseline.argtypes = ct.c_void_p, ct.c_int, ct.c_void_p
    baseline.restype = None

    def run(x):
        state = np.empty(((x.size + 19200) // 320, 26), dtype="<i4")
        baseline(x.ctypes.data, x.size, state.ctypes.data)
        return state
    return run


def local_pcm(path):
    with wave.open(str(path)) as f:
        assert (f.getframerate(), f.getsampwidth(), f.getnchannels()) == (16000, 2, 1)
        return f.readframes(f.getnframes())


def batches(archive):
    files = json.loads((ROOT / "samples/clips.json").read_text())
    included = {v["path"]: v for v in files}
    if archive:
        batch = []
        for path, label, wav, pcm in samples(archive):
            item = included.get(path)
            assert len(pcm) == 32000
            if item:
                assert sha(wav) == item["sha256"] and wav == (ROOT / "samples" / (item["key"]+".wav")).read_bytes()
            batch.append((path, label, pcm, (item or {}).get("key")))
            if len(batch) == 48:
                yield batch
                batch = []
        if batch:
            yield batch
    else:
        yield [(r["path"], r["word"], local_pcm(ROOT / "samples" / (r["key"]+".wav")), r["key"]) for r in files]
    for f in sorted((ROOT / "synthetic").glob("*.wav")):
        yield [(f.name, "synthetic", local_pcm(f), f.stem)]


def event_digest(x, unit):
    bridge.begin(x.tobytes(), unit)
    result = []
    for meta, raw in bridge.run:
        row = json.loads(meta)
        a = np.frombuffer(raw, "<f8")
        # Intermediate extrema for each distinct stop and the exact final score.
        result.append([row["pos"], row["kind"], a.size, float(a.min()), float(a.max())])
    return result


def stream(folder, model, archive):
    assert sys.byteorder == "little" and np.dtype(np.intp).itemsize == 8
    scorer = original()
    cn = native(folder, model)
    setup = bridge.setup((ROOT / "f.py.txt").read_text(), (ROOT / "expanded.py").read_text())
    print(json.dumps({"runtime": json.loads(setup), "machine": platform.machine(),
                      "cc": subprocess.check_output([os.environ.get("CC", "cc"), "--version"],
                      text=True).splitlines()[0]}), flush=True)
    groups = batches(archive)
    while sys.stdin.readline().strip() == "next":
        batch = next(groups, None)
        if not batch:
            print("null", flush=True)
            break
        raw = bytearray()
        records = []
        states = bytearray()
        for path, label, pcm, key in batch:
            x = np.frombuffer(pcm, "<i2")
            state = cn(x)
            hits = ((np.flatnonzero(state[:, 4]) + 1) * 20).tolist()
            values = [] if label == "synthetic" else [float(scorer(x)), float(scorer(x / 32768))]
            events = [event_digest(x, v) for v in [False, True]] if values and key else None
            if events:
                assert all(v == ev[-1][-1] for v, ev in zip(values, events))
            records.append(dict(path=path, label=label, key=key, values=values, hits=hits, frames=len(state),
                                steps=int(state[:, 0].sum()), peak=int(state[:, 2].max()), events=events))
            states.extend(state.tobytes())
            raw.extend(pcm)
        print(json.dumps({"data": base64.b64encode(raw).decode(), "records": records, "cSha": sha(states)},
                         separators=(",", ":"), allow_nan=False), flush=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="wake-check-") as work:
        stream(Path(work), Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else None)
