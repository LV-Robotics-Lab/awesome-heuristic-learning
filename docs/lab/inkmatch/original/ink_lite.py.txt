"""One-shot line drawings. Only NumPy, skeletonization and the two input images."""
import numpy as np
from skimage.morphology import skeletonize


def describe(gray):
    """Sample 88 sites and describe the surrounding ink at three radii."""
    gray = np.asarray(gray)
    if gray.ndim != 2 or gray.dtype != np.uint8 or max(gray.shape)>512:
        raise ValueError("expected a grayscale uint8 image up to 512 x 512")
    pts = np.argwhere(skeletonize(gray < 128))[:, ::-1].astype(np.float32, order="C")
    if len(pts) < 2 or (gray < 128).mean() > .8:
        raise ValueError("need a dark drawing on a light background")
    span = np.ptp(pts, axis=0)
    unit = np.maximum(span, 1)**.55 * span.max()**.45
    mid = (pts.min(0) + span/2)*.6
    pts = (pts-mid-pts.mean(0)*.4)/np.maximum(unit, .28*span.max())
    keep = []
    i = np.square(pts).sum(1).argmax()
    best = np.full(len(pts), np.inf)
    for _ in range(min(88, len(pts))):
        keep.append(i)
        best = np.minimum(best, np.square(pts-pts[i]).sum(1))
        i = best.argmax()
    p = pts[np.resize(keep, 88)]
    x, y = (pts[None] - p[:,None]).transpose(2,0,1)
    radius = np.sqrt(x*x + y*y)
    theta = np.arctan2(y,x)*(12/(2*np.pi))
    sector = np.floor(theta).astype(int)
    frac = theta-sector

    def ring(scale):
        r = radius/scale
        mass = r*np.exp(-1.5*r*r)
        hist = np.zeros((88,12))
        for step, part in enumerate([1-frac,frac]):
            np.add.at(hist, (np.arange(88)[:,None],(sector+step)%12), part*mass)
        hist += .22*(np.roll(hist,1,1)+np.roll(hist,-1,1))
        return np.sqrt(hist/(.15+hist.sum(1,keepdims=True)))

    x,y = 2*p.astype(float).T
    basis = np.column_stack([np.ones_like(x),x,y,x*y,x*x-.35,y*y-.35,
                             x*(y*y-.35),y*(x*x-.35),x*(x*x-.7),y*(y*y-.7)])
    shape = np.hstack([ring(.093),np.sqrt(.35)*ring(.235),np.sqrt(.1)*ring(.65)])
    return p.astype(float),shape,basis


def field(basis, votes, mass):
    """Fit a smooth two-dimensional displacement by a direct linear solve."""
    confidence = .12+.88*mass/(mass+.006)
    target = votes/(mass[:,None]+1e-14)
    penalty = .6*np.diag([3,1,1,2,2,2,3,3,3,3])
    left = basis.T*confidence
    return basis@np.linalg.solve(left@basis+penalty,left@target)


def distance(a,b):
    p,h,P = a
    q,g,Q = b
    diff = (h*h).sum(1)[:,None]+(g*g).sum(1)-2*h@g.T
    dx,dy = (q[None]-p[:,None]).transpose(2,0,1)
    pos = dx*dx+dy*dy
    u,v = np.zeros_like(p),np.zeros_like(q)
    for step in range(1,8):
        forward = (dx-u[:,0,None])**2+(dy-u[:,1,None])**2
        reverse = (dx+v[:,0])**2+(dy+v[:,1])**2
        cost = (forward+reverse)/2 + .012*pos + .03*(.15+1/step)*diff
        if step == 7:
            return float((cost.min(0).mean()+cost.min(1).mean())/2)
        w = (1+cost*step/.018)**-4
        rows,cols = w.sum(1),w.sum(0)
        u = field(P,w@q-rows[:,None]*p,rows)
        v = field(Q,w.T@p-cols[:,None]*q,cols)


def classify(image, templates):
    """Use a list of precomputed describe() results, one per class."""
    query = describe(image)
    costs = [distance(query, ref) for ref in templates]
    return int(np.argmin(costs)), costs
