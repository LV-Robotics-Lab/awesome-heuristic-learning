"""Gallery scoring, after the author's predict(mask) has returned."""
import numpy as np


def score(prediction, reference):
    et, ep, pattern = prediction
    field = np.stack([et, ep])
    density = np.linalg.norm(reference, axis=0) ** 2
    target = density / density.max()
    theta = np.deg2rad(np.arange(19) * 10)
    area = np.broadcast_to(np.sin(theta[:, None]), target.shape)
    difference = pattern - target
    power_rmse = np.sqrt(np.average(difference ** 2, weights=area))
    energy = np.abs(reference) ** 2 * area
    error = np.abs(field - reference) ** 2 * area
    complex_rel = np.sqrt(error.sum() / energy.sum())
    phase = np.abs(np.angle(field * reference.conj(), deg=True))
    phase_mae = np.average(phase, weights=energy)
    return float(power_rmse), float(complex_rel), float(phase_mae)
