"""Check the scalar rounding model for all three reset ranges on this host."""
from fractions import Fraction
import json
import numpy as np


def measure(radius):
    rows = 0
    separate = 0
    fused = 0
    for seed in range(64):
        g = np.random.default_rng(seed)
        x = g.uniform(-radius, radius, size=64)
        u = np.random.default_rng(seed).random(64)
        # The exact rational calculation with one binary64 rounding serves
        # as a portable oracle even on Python 3.12, which lacks math.fma.
        r = Fraction.from_float(radius)
        y = [float(2*r*Fraction.from_float(float(t))-r) for t in u]
        rows += len(x)
        separate += int(np.count_nonzero(x != u*(2*radius)-radius))
        fused += int(np.count_nonzero(x != y))
    return dict(count=rows,two_roundings_differ=separate,one_rounding_differs=fused)


if __name__ == "__main__":
    print(json.dumps({q:measure(q) for q in [0.1,0.2,0.005]},indent=2))
