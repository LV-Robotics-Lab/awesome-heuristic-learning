"""Hub-height, uniform offshore site used by the benchmark.
Port of the PyWake 2.6.20 'main' solver only. See PYWAKE-LICENSE.
All distances here are in units of the 178.3 m rotor diameter.
"""
import math
import numpy as np

MESH = (np.logspace(0, 1.1, 20) - 1) / (10 ** 1.1 - 1)
TI = 0.06


def induction(coef):
    return coef * (.246 + coef * (.0586 + coef * .0883))


def cover(radius, dist):
    """Fraction of a half-unit rotor disk in a top-hat wake."""
    b = np.maximum(.5, radius)
    a = np.minimum(.5, radius)
    part = (dist > b - a) & (dist < a + b)
    out = (dist <= b - a).astype(float)
    if not part.any():
        return out
    x, y, d = b[part], a[part], dist[part]
    m = 1 - 2*np.finfo(float).eps
    alpha = np.arccos(np.clip((x*x + d*d - y*y)/(2*x*d), -m, m))
    beta = np.arccos(np.clip((y*y + d*d - x*x)/(2*y*d), -m, m))
    area = x*x*alpha + y*y*beta - np.sin(alpha)*radius[part]*d
    out[part] = np.maximum(area/(.25*math.pi), 0)
    return out


def downwind(pos, wd, ws, yaw, table):
    speed, watts, thrust = table
    angle = math.radians(90 - wd)
    c, s = math.cos(angle), math.sin(angle)
    across = pos @ [s, -c]
    along = pos @ [-c, -s]
    order = np.argsort(along)
    n = len(pos)
    power, ct, spread, core, bend, added = np.zeros((6, n))
    inflow = np.full(n, ws, float)
    for j, i in enumerate(order):
        theta = math.radians(yaw[i])
        si, co = math.sin(theta), math.cos(theta)
        projected = inflow[i]*co
        power[i] = np.interp(projected, speed, watts)
        ct[i] = np.interp(projected, speed, thrust)*co**2
        # Niayifar wake growth, using local turbulence.
        spread[i] = .004 + .38*math.hypot(TI, added[i])
        core[i] = .2*math.sqrt((1+1/math.sqrt(1-min(.899, ct[i])))/2)
        bend[i] = .5*ct[i]*si*co**2
        if j+1==n:
            break
        tail = order[j+1:]
        dx = along[tail] - along[i]
        # Integrate Jiménez deflection at the 20 upstream quadrature nodes.
        steps = dx[:,None]*MESH
        slope = np.tan(bend[i]/(1+.1*steps)**2)
        drift = np.sum(np.diff(steps, axis=1)*(slope[:,1:]+slope[:,:-1])/2, axis=1)
        dy = across[tail] - across[i] + drift
        sigma = core[i] + spread[i]*dx
        deficit = np.minimum(1, 2*induction(ct[i]/(8*sigma**2)))
        inflow[tail] -= inflow[i]*deficit*np.exp(-.5*(dy/sigma)**2)
        # Only the largest area-weighted Crespo–Hernández increment survives.
        delta = .73*max(1e-10,induction(ct[i]))**.8325*TI**-.0325
        extra = delta*np.maximum(dx,1e-10)**-.32*cover(2*sigma,np.abs(dy))*(dx>0)
        added[tail] = np.maximum(added[tail], extra)
    return dict(power=power, ct=ct, inflow=inflow, grow=spread, radius=core,
                bend=bend, turbulence=np.hypot(TI, added))
