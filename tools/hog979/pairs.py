"""Shared, label-free full-set check for native and Pyodide."""

from collections import Counter
import hashlib
import json

import numpy as np


def require(test, reason):
    if not test:
        raise ValueError(reason)


class Pairs:
    def __init__(self, model):
        self.model = model
        self.pattern = self.weights_digest = self.chars_digest = None
        self.digits = Counter()
        self.n = self.peak = 0

    def block(self, images):
        # predictions (untouched / stepped), one slope, 288 features, 10 scores.
        out = np.empty((len(images), 301), dtype="<f8")
        for k, image in enumerate(images):
            direct = self.model.original(image.copy())
            require(type(direct) is int and 0 <= direct <= 9, "invalid prediction")
            values, path = {}, {}
            for key, val, calls in self.model.steps(image.copy()):
                values[key] = val
                path[key] = list(calls)
            if self.pattern is None:
                self.pattern = path
                require(list(path) == list(self.model.info["spans"]), "missing step")
                require("affine_transform" in path["warp"] and "gradient" in path["grad"]
                        and "argmax" in path["winner"], "missing calls")
                packed = bytes(values["packed"])
                self.chars_digest = hashlib.sha256(packed).hexdigest()
                self.weights = values["weights"].copy()
                self.weights_digest = hashlib.sha256(self.weights.astype("u1").tobytes()).hexdigest()
                independent = [v // 3**k % 3 for k in range(5) for v in packed]
                require(len(packed) == 576 and self.weights.shape == (10, 288), "packing shape")
                require(self.weights.ravel().tolist() == independent, "trit order")
                self.digits.update(independent)
            require(path == self.pattern and np.array_equal(values["weights"], self.weights),
                    "inconsistent path or coefficients")
            require(direct == values["return"] == values["winner"], "observer changed label")
            feat, scores = values["features"].ravel(), values["scores"]
            # Independent centered ternary readout. Same additive offset for all digits.
            centered = (self.weights - 1) @ feat
            self.peak = max(self.peak, float(np.max(abs(scores - centered - feat.sum()))))
            require(int(centered.argmax()) == direct, "centered score disagreement")
            out[k, :3] = direct, values["return"], values["slope"]
            out[k, 3:291] = feat
            out[k, 291:] = scores
            self.n += 1
        require(np.isfinite(out).all(), "nonfinite outputs")
        return out

    def summary(self):
        return {"count": self.n, "calls": self.pattern, "weights_sha256": self.weights_digest,
                "ordinals_sha256": self.chars_digest, "coefficient_counts": dict(self.digits),
                "max_common_offset_residual": self.peak,
                "versions": {k: v for k, v in self.model.info.items() if k != "spans"}}
