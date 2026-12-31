"""Fixed-scene lateral lift. Only the clock and four finger targets are needed."""
import numpy as np

P = {'open': 0.14, 'squeeze': -0.006, 'lift': 0.61, 'y': -1.0, 'z': 225.5}


def smooth(x):
    x = max(0., min(1., x))
    return x*x*(3-2*x)


class Policy:
    def act(self, obs):
        t = round(obs['time'], 3)
        u = np.zeros(28)
        # Integrate a trapezoid sampled at decision midpoints over 480 ms.
        mid = t + .005
        speed = max(0., min(mid/.14, 1., (.48-mid)/.14))
        u[:3] = np.array([.12, P['y']*.001, P['z']*.001-.34])*(speed/.34)
        dt = mid-P['lift']
        u[2] += .5*max(0., min(dt/.13, 1., (.65-dt)/.13))
        # Fold middle and ring. Spread index and little, then close symmetrically.
        prep = smooth(t/.27)
        u[15] = u[19] = .95*prep
        u[12] = (P['open']+P['squeeze'])*smooth((t-.30)/.30)-P['open']*prep
        u[25] = -u[12]
        return u
