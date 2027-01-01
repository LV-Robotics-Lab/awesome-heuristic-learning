"""Independent fit to the public aluminum-rod measurements.

Jianwei Yang describes the equations and reports rounded errors. His solver,
sampling choices and fitting bounds were unavailable for this comparison.
https://x.com/jw2yang4ai/status/2138908009334284781
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy import __version__ as scipy_version
from scipy.optimize import least_squares
from scipy.signal import lfilter

from measurements import FILES, read_data

# Fit the rate k = α / Δx² directly without assuming the physical sensor pitch.
LAPLACIAN = 2 * np.eye(4) - np.eye(4, k=1) - np.eye(4, k=-1)
EIGENVALUES, VECTORS = np.linalg.eigh(LAPLACIAN)
RATES = [(5, "full_rate"), (1, "coarser_sensitivity")]
INITIAL = {"none": [1.0], "proportional": [1.0, .01], "constant": [1.0, .1]}


def simulate(data, p, dt, mode):
    """Propagate all four interior modes with linearly interpolated endpoints."""
    k = p[0]
    beta = p[1] if mode == "proportional" else 0.0
    rates = k * EIGENVALUES + beta
    inputs = data[:, :, (0, -1)] @ (k * VECTORS[[0, -1], :])
    if mode == "constant":
        inputs -= p[1] * VECTORS.sum(axis=0)
    states = np.empty_like(inputs)
    states[:, 0] = data[:, 0, 1:-1] @ VECTORS
    decay = np.exp(-dt * rates)
    area = -np.expm1(-dt * rates) / rates
    right = (1 - area / dt) / rates
    left = area - right
    forcing = inputs[:, :-1] * left + inputs[:, 1:] * right
    forcing[:, 0] += states[:, 0] * decay
    for i in range(4):
        states[:, 1:, i] = lfilter(
            [1.0], [1.0, -decay[i]], forcing[:, :, i], axis=1
        )
    return states @ VECTORS.T


def fit(data, dt):
    train, test = data[:6], data[6:]
    results = {"dt_s": dt, "drop_t0": True}

    def rmse(x):
        return float(np.mean(x * x) ** .5)

    for mode, init in INITIAL.items():
        def error(p):
            y = simulate(train, p, dt, mode)
            return (y[:, 1:] - train[:, 1:, 1:-1]).ravel()

        r = least_squares(error, init, bounds=(1e-7, np.inf), max_nfev=160,
                          ftol=1e-10, xtol=1e-10)
        if not r.success:
            raise RuntimeError(r.message)
        y = simulate(test, r.x, dt, mode)
        residual = y[:, 1:] - test[:, 1:, 1:-1]
        sel = np.arange(test.shape[1]) * dt >= 240
        results[mode] = {
            "parameters": r.x.tolist(),
            "rmse_train": rmse(r.fun),
            "rmse_test": rmse(residual),
            "per_test": [rmse(x) for x in residual],
            "TC3_last_min": [float(a) for a in y[:, sel, 1].mean(1)],
            "success": bool(r.success),
            "evals": r.nfev,
            "stop": r.message,
        }
    results["measured_TC3_last_min"] = test[:, sel, 2].mean(1).tolist()
    return results


def report(data):
    return {
        "train": FILES[:6],
        "test": FILES[6:],
        "numpy": np.__version__,
        "scipy": scipy_version,
        "boundary": ("Independent refit from nine public data files. The author did not "
                     "specify the original parameter bounds or the numerical scheme, so "
                     "the matching rounded RMSEs do not establish algorithm identity."),
        "method": ("Continuous-time diffusion with linearly interpolated measured endpoints, "
                   "arithmetic mean squared error over four internal sensors and all forecast "
                   "times. Positive rates. No upper bounds, including for the alternative "
                   "constant-loss control."),
        "reported_in_article": {"none": 8.62, "proportional": .49, "constant": 4.20},
        "full_rate": fit(data, .2),
        "coarser_sensitivity": fit(data[:, ::5], 1.0),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Optional Mendeley V1 ZIP")
    args = parser.parse_args()
    print(json.dumps(report(read_data(args.archive)), indent=2))
