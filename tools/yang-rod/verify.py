"""Verify the physical model, construction of the input and the test split.

Optionally write a short-lived binary test oracle. The gallery never reads it.
Uses the numeric coefficients recorded in metrics.json, independent of any
drift in a new SciPy fit on another architecture.
"""
import argparse
import json
from pathlib import Path
import sys

import numpy as np

from measurements import EXTRACT, EXTRACT_HASH, FILES, HERE, SHAPE, read_data, read_zip
from reference import INITIAL, RATES, simulate


def rmse(values):
    return float(np.mean(values * values) ** .5)


def verify(archive=None, oracle=None):
    if not __debug__:
        raise RuntimeError("This check requires Python assertions")
    data = read_data()
    assert data.shape == SHAPE
    if archive:
        assert read_zip(archive) == EXTRACT.read_bytes()
    metrics = json.loads((HERE / "metrics.json").read_text())
    assert metrics["train"] + metrics["test"] == FILES
    assert not set(metrics["train"]).intersection(metrics["test"])
    assert all(n.startswith(("50al", "75al")) for n in metrics["train"])
    assert all(n.startswith("100al") for n in metrics["test"])

    # With no loss, a linear profile and constant endpoints are stationary.
    line = np.broadcast_to(np.linspace(30., 2., 6), (1, 1501, 6)).copy()
    stable = simulate(line, [.75], .2, "none")
    np.testing.assert_allclose(stable, line[:, :, 1:-1], atol=2e-11, rtol=0)

    count = 0
    cases = []
    for hz, key in RATES:
        x = data[:, ::5 // hz]
        for change in (False, True):
            for mode in INITIAL:
                result = metrics[key][mode]
                assert result["success"]
                p = result["parameters"]
                if change:
                    # These values correspond to k minus one octave and a
                    # 50-percent increase of the loss slider in the gallery.
                    p = [p[0] * .5, *(a * 1.5 for a in p[1:])]
                y = simulate(x, p, 1 / hz, mode)
                hidden = x.copy()
                hidden[:, 1:, 1:-1] = np.nan
                # Blanking the targets does not change a prediction.
                assert np.array_equal(simulate(hidden, p, 1 / hz, mode), y)
                stop = 80 * hz + 1
                hidden[:, stop:, ::5] += 100
                earlier = simulate(hidden, p, 1 / hz, mode)[:, :stop]
                assert np.array_equal(earlier, y[:, :stop])
                np.testing.assert_allclose(y[:, 0], x[:, 0, 1:-1], atol=1e-12, rtol=0)
                if not change:
                    residual = y[:, 1:] - x[:, 1:, 1:-1]
                    assert abs(rmse(residual[6:]) - result["rmse_test"]) < 1e-10
                    assert abs(rmse(residual[:6]) - result["rmse_train"]) < 1e-10
                    assert round(rmse(residual[6:]), 2) == metrics["reported_in_article"][mode]
                    count += residual.size
                cases.append(y[:, 1:].astype("<f8").tobytes())
    assert count == 194400
    if oracle:
        with oracle.open("xb") as stream:
            for chunk in cases:
                stream.write(chunk)
    return {
        "shape": list(SHAPE),
        "bytes": EXTRACT.stat().st_size,
        "sha256": EXTRACT_HASH,
        "measured_temperatures": int(data.size),
        "archive_verified": archive is not None,
        "held_out_interior_predictions_per_model_5Hz": 18000,
        "fixed_coefficients": count,
        "perturbed_coefficients": count,
        "stationary_profile": "passed",
        "initial_condition": "passed",
        "withheld_targets": "passed",
        "future_endpoints": "passed",
        "test_split": "passed",
        "pooled_error_both_rates": "passed",
        "python": sys.version.split()[0],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Optional original Mendeley V1 ZIP")
    parser.add_argument("--oracle", type=Path, help="New temporary file for compare.mjs")
    args = parser.parse_args()
    print(json.dumps(verify(args.archive, args.oracle), indent=2))
