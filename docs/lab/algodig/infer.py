"""Single-word adapter for AlgoDig's original functions.

Input is a decoded, mono WAV in floating-point units. Reproduce the gain
and 8 kHz polyphase filter in many/sound_input.py. Apply the original
features.describe, front.reduced (via recipe.patches) and the compact
temporal_pool.py listing with our independently refitted weights.

The optional reverse test from temporal_pool.py flips *contribution rows*.
It changes neither the recording nor the order of the derivative calculation.
The classifier receives no recording ID, word label or speaker metadata.
"""

import math
import numpy as np
from scipy.signal import resample_poly


def load_weights(path):
    expected = {
        "center": (20,),
        "scale": (20,),
        "mix": (24,),
        "mu": (24, 20),
        "var": (24, 20),
        "global_w": (984, 10),
        "time_w": (3936, 10),
    }
    with np.load(path, allow_pickle=False) as archive:
        params = {k: archive[k] for k in expected}
    for k, shape in expected.items():
        v = params[k]
        assert v.dtype == np.float64 and v.shape == shape
        assert np.isfinite(v).all()
    assert all((params[k] > 0).all() for k in ("mix", "scale", "var"))
    return params


def infer(mono, rate, params, reverse=False):
    """Return signed ridge scores and both top-1 indices."""
    if len(mono) < rate / 40 or np.ptp(mono) == 0:
        raise ValueError("Short or constant recording")
    x = mono.astype(np.float64) * 32768.
    step = math.gcd(rate, 8000)
    y = resample_poly(x, 8000 // step, rate // step)
    cep = describe(y)[:, :10]
    raw = patches(cep[None])[0]
    f = (raw - params["center"]) / params["scale"]
    H = contributions(f, params["mix"], params["mu"], params["var"])
    if reverse:
        H = H[::-1]
    whole, regional = pool(H)
    a = whole @ params["global_w"]
    b = regional @ params["time_w"]
    return a, b, int(a.argmax()), int(b.argmax())
