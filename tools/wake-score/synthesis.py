"""Optional, offline smoke inputs only. Never imported by the website or detector.
Run after obtaining the specified Apache-2.0 model and its tokens table.
"""
import hashlib
import sys
import wave
from pathlib import Path

import numpy as np
import onnxruntime as ort
from scipy.signal import resample_poly

REV = "ae95e353daa4b3fa413d5ec298532a1ae37300cc"
EXPECTED = "c37544d41bd1686b14e9ba157dc072e23bbf2bab2cdea271383e993abd6fdcae"
TOKENS = "50b45a7b7de1752fd3c7b4755661c285f1547f59186eca2281089a81307ad953"
TEXT = {
    "xz": "sil n i2 #0 h ao3 #1 x iao3 #0 zh iii4 #0 sil eos",
    "xm": "sil n i2 #0 h ao3 #1 x iao3 #0 m ing2 #0 sil eos",
}


def synthesize(model, tokens, out):
    if hashlib.sha256(model).hexdigest() != EXPECTED or hashlib.sha256(tokens).hexdigest() != TOKENS:
        raise ValueError("Unexpected VITS model or token inventory")
    symbols = {key: int(value) for key, value in (line.split() for line in tokens.decode().splitlines())}
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    ort.set_seed(2026)
    session = ort.InferenceSession(model, sess_options=opts, providers=["CPUExecutionProvider"])
    meta = session.get_modelmeta().custom_metadata_map
    print(meta)
    assert int(meta["add_blank"]) == 0 and int(meta["sample_rate"]) == 8000
    out.mkdir(exist_ok=True, parents=True)
    for speaker in [0, 1]:
        for name, phones in TEXT.items():
            ids = [symbols[p] for p in phones.split()]
            options = dict(x=np.array([ids], "int64"), x_length=np.array([len(ids)], "int64"),
                           noise_scale=np.array([0.5], "float32"), noise_scale_w=np.array([0.25], "float32"),
                           length_scale=np.array([0.85], "float32"), sid=np.array([speaker], "int64"))
            src = session.run(["y"], options)[0].reshape(-1)
            # A per-file peak limit and resampling affect only these smoke inputs.
            x = resample_poly(src.astype("float64"), 2, 1)
            pcm = np.rint(x * (25000 / np.max(np.abs(x)))).astype("<i2")
            file = out / f"{name}-{speaker}.wav"
            with wave.open(str(file), "wb") as f:
                f.setnchannels(1)
                f.setsampwidth(2)
                f.setframerate(16000)
                f.writeframes(pcm.tobytes())
            print(file.name, len(pcm), hashlib.sha256(file.read_bytes()).hexdigest())


if __name__ == "__main__":
    root = Path(sys.argv[1])
    synthesize((root / "vits-aishell3.onnx").read_bytes(), (root / "tokens.txt").read_bytes(), Path(sys.argv[2]))
