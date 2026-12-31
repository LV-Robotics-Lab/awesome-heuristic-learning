"""Optional diagnostic binding for Ant and HalfCheetah phase functions.
The source classes keep their original code. Only their private reference
to np changes in this mode. All other modules, including Gym, use NumPy.
"""
import numpy as np
from js import pp_world


def phase_sin(x):
    return np.float64(pp_world.phase_sin(float(x)))


def phase_cos(x):
    return np.float64(pp_world.phase_cos(float(x)))


class ArmMath:
    def __getattr__(self, key):
        return getattr(np, key)

    @staticmethod
    def sin(x):
        if np.isscalar(x):
            return phase_sin(x)
        return np.array([phase_sin(y) for y in x])

    @staticmethod
    def cos(x):
        if np.isscalar(x):
            return phase_cos(x)
        return np.array([phase_cos(y) for y in x])
