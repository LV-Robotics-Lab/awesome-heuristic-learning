"""Cross-check the URDF transforms used for rendering against VAMP's sphere model."""
from pathlib import Path
import ctypes as c
import numpy as np
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist
from shape import representation, forward, spheres


def main():
    lib = c.CDLL('./plain.so')
    lib.balls.restype = None
    body, hull = representation(Path('vamp'))
    poses = [np.fromfile(Path('paths')/(name+'.bin'), '<f4').reshape(-1, 14)
             for name in ('rack', 'e0001', 'm0594', 'h0550')]
    v = np.empty((75, 4), '<f4')
    worst = 0
    count = 0
    for q in np.vstack(poses):
        transforms = forward(body, q)
        points = np.array([s for _, s in spheres(hull, transforms)])
        assert points.shape == v.shape
        lib.balls(c.c_void_p(q.ctypes.data), c.c_void_p(v.ctypes.data))
        err = cdist(v, points)
        order = linear_sum_assignment(err)
        worst = max(worst, err[order].max())
        count += 1
    assert worst < 1e-6
    print(count, 'poses, maximum 4D sphere discrepancy in metres', worst)


if __name__ == '__main__':
    main()
