"""Local, disclosed interpretations of Cheng's absent observation and motion APIs."""
import math
import numpy as np


# Cloud selection semantics adapted from YQ's MIT jepa-rgb peers/probes.py.
# The input comes exclusively from current MuJoCo collision geometry.
class Cloud:
    def __init__(self, xy, height, color):
        self.p, self.h, self.col = xy, height, color

    @property
    def c(self):
        return self.p.mean() if len(self.p) else 0j

    def sel(self, keep):
        return Cloud(self.p[keep], self.h[keep], self.col[keep])

    def __call__(self, h):
        return self.sel(abs(self.h-h) < .01)

    def mode(self, first, last):
        h = self.h[(self.h >= first) & (self.h <= last)]
        values, count = np.unique(h, return_counts=True)
        return float(values[np.argmax(count)])

    def r(self, radius):
        return self.sel(abs(self.p) < radius)

    def __getitem__(self, interval):
        x = self.p.real
        return self.sel(x < interval.stop if interval.start is None else x >= interval.start)

    def y(self, side):
        return self.sel(self.p.imag*side > 0)

    def rgb(self, key, tolerance):
        return self.sel(abs(self.col-key) <= tolerance)

    def top(self, fraction):
        return self.sel(self.h >= np.quantile(self.h, 1-fraction))

    def box(self, c, x, y):
        d = self.p-c
        return self.sel((abs(d.real) < x) & (abs(d.imag) < y))


def scan(geoms):
    """Raycast vertically through 1 mm cells. Keep the top visible surface.

    Geoms are box (6) and cylinder (5) shapes in SI. The fixture sensor
    excludes the grippers, infinite ground and decorative parts. Color codes
    are 28 for the target mat and 1 for ordinary contact surfaces.
    """
    height = np.full((680, 440), -np.inf)
    color = np.zeros_like(height, dtype=np.int16)
    for kind, position, orientation, size, rgb in geoms:
        center = 1000*np.asarray(position)
        R = np.asarray(orientation).reshape(3, 3)
        h = 1000*np.asarray(size)
        cylinder = kind == 5
        if cylinder:
            h = h[[0, 0, 1]]
        bound = np.abs(R) @ h
        low = np.maximum(0, np.floor(center[:2]-bound[:2]+[340, 220]).astype(int))
        high = np.minimum([680, 440], np.ceil(center[:2]+bound[:2]+[340, 220]).astype(int))
        if np.any(high <= low):
            continue
        u, v = slice(low[0], high[0]), slice(low[1], high[1])
        x, y = np.ogrid[u, v]
        ox, oy = x-339.5-center[0], y-219.5-center[1]
        origin = [ox*R[0, i]+oy*R[1, i] for i in range(3)]
        axis = R[2]
        upper = np.full(origin[0].shape, np.inf)
        lower = -upper.copy()
        valid = np.ones_like(upper, dtype=bool)
        for i in ((2,) if cylinder else range(3)):
            q, z = origin[i], axis[i]
            if abs(z) <= 1.e-13:
                valid &= abs(q) <= h[i]
            else:
                t, radius = -q/z, h[i]/abs(z)
                upper = np.minimum(upper, t+radius)
                lower = np.maximum(lower, t-radius)
        if cylinder:
            a = axis[0]**2+axis[1]**2
            c = origin[0]**2+origin[1]**2-h[0]**2
            if a < 1.e-18:
                valid &= c <= 0
            else:
                b = origin[0]*axis[0]+origin[1]*axis[1]
                disc = b*b-a*c
                valid &= disc >= 0
                span = np.sqrt(np.maximum(0, disc))
                upper = np.minimum(upper, (-b+span)/a)
                lower = np.maximum(lower, (-b-span)/a)
        hit = upper+center[2]
        visible = valid & (upper >= lower) & (hit >= -.001) & (hit > height[u, v])
        height[u, v][visible] = hit[visible]
        color[u, v][visible] = rgb
    ii, jj = np.nonzero(np.isfinite(height))
    return Cloud(ii-339.5+1j*(jj-219.5), np.rint(height[ii, jj]), color[ii, jj])


def nearest(a, old):
    return old+math.atan2(math.sin(a-old), math.cos(a-old))


def packet(values):
    """JSON-safe copy of a call boundary for native comparison."""
    return [[float(q.real), float(q.imag)] if isinstance(q, complex) else float(q) for q in values]


class Motion:
    # Public callbacks use millimeters and radians. Internally hands always
    # contain XYZ, gripper yaw, roll and full gap in SI.
    def __init__(self, scene):
        self.hands = [list(row) for row in scene['home']]
        self.n = scene['n']

    def plan(self, name, args, options):
        start = self.hands
        end = [row.copy() for row in start]
        if name == 'm':
            for side in range(self.n):
                row = args[5*side:5*side+5]
                at, z = row[:2]
                target = end[side]
                target[:3] = float(at.real)*.001, float(at.imag)*.001, float(z)*.001
                if len(row) > 2:
                    target[3] = nearest(float(row[2])-math.pi/2, target[3])
                if len(row) > 3:
                    target[5] = float(row[3])*.002
                if len(row) > 4:
                    target[4] = -float(row[4])
        elif name == 'Z':
            for row in end[:self.n]:
                row[2] = float(args[0])*.001+(row[2] if len(args) > 1 and args[1] else 0)
        elif name == 'G':
            for row in end[:self.n]:
                row[5] = .002*float(args[0])
        elif name == 'A':
            end[0][3] = nearest(float(args[0])-math.pi/2, start[0][3])
        else:
            raise ValueError(name)
        if not all(map(math.isfinite, (v for row in end for v in row))):
            raise ValueError('Nonfinite callback')
        duration = max(max(math.dist(a[:3], b[:3])/.46, abs(a[2]-b[2])/.35,
                           abs(a[4]-b[4])/2.6, abs(a[3]-b[3])/3.2, abs(a[5]-b[5])/.086)
                       for a, b in zip(start, end))
        steps = int(options.get('t', max(8, math.ceil(50*duration))))
        return dict(name=name, start=start, goal=end, steps=steps, args=packet(args), options=options)

    def sample(self, segment, frame):
        x = frame/segment['steps']
        u = x*x*(3-2*x)
        self.hands = [[a+(b-a)*u for a, b in zip(old, new)]
                      for old, new in zip(segment['start'], segment['goal'])]
        return self.hands
