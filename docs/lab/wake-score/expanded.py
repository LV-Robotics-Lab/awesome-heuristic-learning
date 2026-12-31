"""Expanded evaluation order of @xxm459259's 271-byte f. See f.py.txt."""
from numpy import *


def f(x):
    frames = x.reshape(32, -1)
    magnitudes = abs(fft.rfft(frames))
    sums = cumsum(magnitudes, 1)
    edges = r_[:12] ** 2
    bands = diff(sums[:, edges])
    s = log1p(bands)
    centered = (s - s.mean()).clip(0)
    scaled = centered / (s.std() + 1)
    z = fft.rfft2(scaled)
    phase = angle(z[:, :1])
    aligned = z / exp(1j * phase)
    restored = fft.irfft2(aligned)
    features = restored.clip(0)[r_[:8, -8:0]].ravel()
    key = r_[*b'~3(_+e0qh`|Wilc%jw`N'].astype(int64)
    packed = (key * 2 + 9) ** 9
    weights = packed.view('b')
    return features @ weights
