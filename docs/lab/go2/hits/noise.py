import numpy as np
LIMIT = 6250
def perturbations(seed, bias):
    rng=np.random.default_rng(seed+817521)
    noise=rng.normal(size=(LIMIT,38))*np.r_[np.zeros(4),[.025]*3,[.12]*3,
                                            [.002]*12,[.04]*12,[2.5]*4]
    yaw_error=bias+rng.normal(0,.001,LIMIT)
    cs,sn=np.cos(yaw_error/2),np.sin(yaw_error/2)
    return np.column_stack((cs, sn, noise))
